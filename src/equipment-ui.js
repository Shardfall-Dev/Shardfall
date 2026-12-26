
/* ================= EQUIPMENT UI (v0.25): paper doll window, backpack, item tooltips, drag and drop, armor crafting =================
   Every change to items goes through the validated commands in SF.EQ (equipItem, unequipItem, dropItem, pickupItem, splitStack,
   mergeStacks, craftItem, repairItem); this file only draws and routes input. */
const EQ = SF.EQ;

/* ---------- silhouettes: empty-slot hints and stand-in icons for pieces that have no painted art yet ---------- */
const EQ_PATHS = {
  head: 'M4 14C4 7 8 4 12 4s8 3 8 10v5h-5v-5H9v5H4z', neck: 'M5 8q7 5 14 0l-1 7q-6 5-12 0z',
  chest: 'M6 4l3-1q3 3 6 0l3 1 3 5-3 2v10H6V11L3 9z', arms: 'M3 6l6-2 2 4-4 3 1 9H4zM21 6l-6-2-2 4 4 3-1 9h4z',
  hands: 'M7 21V11l1-6h2v5l1-6h2v6l1-5h2v6l2-2 1 1-3 6v5z', legs: 'M6 3h12v7l-2 11h-3l-1-11-1 11H8L6 10z',
  feet: 'M7 4h5v11l8 2v4H6z', weapon: 'M17 3h4v4L10 17l2 2-2 2-2-2-3 3-3-3 3-3-2-2 2-2 2 2z',
  shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z', cloak: 'M8 3h8l1 3 4 15H3L7 6z',
  ring: 'M12 6a6 6 0 1 0 .01 0zM12 9a3 3 0 1 1-.01 0z', bracelet: 'M12 6a8 6 0 1 0 .01 0zM12 9a5 3 0 1 1-.01 0z',
  necklace: 'M5 4q7 12 14 0h-2q-5 9-10 0zM10 14h4l-2 5z', belt: 'M2 9h20v6H2zM10 8h4v8h-4z',
  shirt: 'M7 3h3q2 2 4 0h3l5 5-3 3-2-2v12H7V9l-2 2-3-3z', trousers: 'M6 3h12l1 18h-5l-2-12-2 12H5z',
  robe: 'M9 2h6l2 4 4 16H3L7 6z', tunic: 'M7 3h3l2 4 2-4h3l1 19H6z' };
function eqSvg(slot, col, size, op) { const d = EQ_PATHS[slot] || EQ_PATHS.chest; return `<svg class="eqsvg" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" style="opacity:${op === undefined ? 1 : op}"><path d="${d}" fill="${col}" fill-rule="evenodd" stroke="rgba(0,0,0,.65)" stroke-width=".8"/></svg>`; }
const isDefaultMat = (d, m) => !m || m === 'iron' || m === 'regular' || m === 'pine' || d.fixedMat;
/* backpack icons: the item's own painted tile, else a matching existing tile (e.g. the old plate armor for the plate chest),
   else the slot silhouette in the material colour; a small corner chip marks a non-default material */
const baseBagIcon = bagIcon;
bagIcon = function (it, size) {
  const d = SF.ITEMS[it.id]; if (!d) return baseBagIcon(it, size);
  const r = BAG_ICONS.rect[it.id] || (d.icon && BAG_ICONS.rect[d.icon]);
  // GM-003 / GM-006: the painted tile itself takes the material's colour (src/mattint.js), for armour and weapons alike; no badge needed
  const tu = r && typeof matIconUrl === 'function' ? it.rhue ? rareIconUrl(r, it) : matIconUrl(r, matTintSpec(it)) : null;
  if (tu) return `<i class="bagico gearico" aria-hidden="true" data-icon="${esc(it.id)}" data-mat="${esc(SF.matOf(it) || '')}" style="width:${size}px;height:${size}px;background-image:url(${tu});background-size:contain;background-position:center"></i>`;
  if (!d.fam) return baseBagIcon(it, size);
  const m = SF.matOf(it), col = EQ.matColor(d.fixedMat || m), chip = '';   // no corner badge (Asmax 2026-12-02): the art or the silhouette itself is in the material's colour
  const gu = !r && gearIconUrl(it);   // no painted icon of its own: its piece of the new equipment art, in its materials (when on)
  if (gu) return `<i class="bagico gearico" aria-hidden="true" data-icon="${esc(it.id)}" style="width:${size}px;height:${size}px;background-image:url(${gu});background-size:contain;background-position:center"></i>`;
  if (r) { const k = size / r[2]; return `<i class="bagico" aria-hidden="true" data-icon="${esc(it.id)}" style="width:${size}px;height:${size}px;background-size:${BAG_ICONS.w * k}px ${BAG_ICONS.h * k}px;background-position:${-r[0] * k}px ${-r[1] * k}px">${chip}</i>`; }
  return `<i class="bagglyph eqglyph" aria-hidden="true" data-icon="${esc(it.id)}" style="width:${size}px;height:${size}px">${eqSvg(d.slot, col, Math.round(size * .86))}${chip}</i>`;
};

/* ---------- item tooltips: one builder for the backpack, paper doll, crafting, vendor and loot windows ---------- */
const f1w = v => (Math.round(v * 10) / 10).toFixed(1);
/* QA-14 (PR #690): one item's weight, from the item itself (never the rounded stack total divided back), with enough places to be
   the same for 1, 19, 20 or 100 of them: 0.05 stays 0.05 */
const fUnitW = v => !(v > 0) ? '0.0' : v >= .1 ? f1w(v) : v >= .01 ? String(+v.toFixed(2)) : v >= .001 ? String(+v.toFixed(3)) : '<0.001';
const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + f1w(Math.abs(v)).replace(/\.0$/, '');
const dmgRange = (w, sc) => { const lo = w.dmg[0], hi = w.dmg[1]; return sc ? [Math.floor(lo * sc), Math.floor(hi * sc)] : [lo, hi]; };
/* the compact V1.1 weapon lines: skill and hands, damage and its types, speed, reach, the innate property and the automatic proc.
   No cooldowns are shown (they are internal), and there is nothing to press. */
const typeText = w => Object.entries(w.types).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + (v < 1 ? ' ' + Math.round(v * 100) + '%' : '')).join(', ');
const youDelay = w => typeof swingDelayOf === 'function' && P ? swingDelayOf(P, w) : SF.swingDelay(100, w, 100, 100);
function tipLines(it) {
  const d = SF.ITEMS[it.id]; if (!d) return [['', '']]; const L = [];
  if (it.id === 'pet_deed') return SF.SK.petDeedLines(it, it.pet && MON[it.pet.type]);   // owner 12-19: a pet deed shows its animal's grade and numbers
  const w = SF.weaponOf(it), m = SF.matOf(it);
  if (d.fam && d.slot) {
    if (d.cat === 'armor' || d.cat === 'clothing') L.push(['Armor family', EQ.FAMILIES[d.fam].n]);
    L.push(['Slot', EQ.SLOT[d.slot].n]);
    if (d.fixedMat || m) L.push(['Material', EQ.matLabel(d.fixedMat || m) + (it.sec ? ' · studs ' + EQ.matLabel(it.sec) : '')]);
    if (d.cat === 'shield') L.push(['Shield AR', f1w(EQ.shieldAR(it)) + ' · parry with Parrying']);
    else if (d.cat !== 'jewelry') L.push(['Armor protection', f1w(EQ.protection(it, it.unid)) + (!it.unid && it.magic && it.magic.k === 'def' ? ' (incl. +' + it.magic.l + ' magic)' : '') + (d.slot && EQ.SLOT[d.slot].regions.length ? ' · ' + EQ.SLOT[d.slot].regions.map(g => EQ.REGION_N[g]).join(', ') + ' ' + Math.round(EQ.coverage(d.slot) * 100) + '%' : '')]);
  } else if (w) { L.push(['Weapon', `${SF.SKILL[w.skill].n} · ${w.two ? 'two-handed' : 'one-handed'}`]); const dm = SF.itemDamage(it, { hideMagic: !!it.unid }), [a, b] = dm.base;   // an unidentified magic level stays hidden on the card (the swing still uses it)
    const pc = v => Math.round(Math.abs(v) * 100) + ' %', parts = [dm.quality ? (dm.quality > 0 ? '+' : '−') + pc(dm.quality) + ' ' + (it.quality === 'exceptional' ? 'exceptional' : 'poor') : '', dm.metal ? `+${pc(dm.metal)} ${SF.matName(dm.metalName)}` : '', dm.magic ? `+${pc(dm.magic)} magic` : ''].filter(Boolean);   // v2: gear is a share of the roll
    L.push(['Damage', a + '–' + b + (parts.length ? ' (' + parts.join(', ') + ') → ' + dm.range[0] + '–' + dm.range[1] : '') + ' · ' + typeText(w)]);
    if (dm.wear < 1) L.push(['Worn blade', 'blows land at ' + Math.round(dm.wear * 100) + '% of that', 'warn']);
    if (!it.unid && it.magic && (it.magic.k === 'acc' || it.magic.a)) L.push(['Magic', '+' + SF.SK.magicAcc(it) + ' ' + SF.SKILL[w.skill].n + ' to hit']);
    L.push(['Your damage', (() => { const sc = SF.damageScale({ tactics: P ? sv('tactics') : 0, anatomy: P ? sv('anatomy') : 0, str: P ? P.str : 50 }); return Math.floor(dm.worn[0] * sc) + '–' + Math.floor(dm.worn[1] * sc) + ' with your skills'; })()]);
    L.push(['Speed', w.int.toFixed(1) + ' s · you: ' + youDelay(w).toFixed(2) + ' s']);
    L.push(['Reach', (w.ammo ? w.reachTiles + ' tiles · ' + w.ammo + 's' : w.reachTiles + (w.reachTiles > 1 ? ' tiles' : ' tile'))]);
    if (m && !d.fam) L.push(['Material', SF.matName(m)]);
    if (w.innText) L.push(['Innate', w.innText]);
    if (w.proc) L.push(['Automatic', SF.PROC.describe(w)]); if (w.poison) L.push(['Venom', 'can carry poison']); }
  else if (d.legacy) L.push(['Old suit', 'Converted to pieces when your save loads']);
  else L.push(['Type', cap1(d.cat || 'item') + (it.qty > 1 ? ' · ' + it.qty : '')]);
  L.push(['Weight', f1w(SF.itemWt(it)) + (it.qty > 1 ? ' (' + fUnitW(SF.unitWt(Object.assign({}, it, { items: null }))) + ' each)' : '')]);
  const req = EQ.strReq(it); if (req) L.push(['Required Strength', String(req), P && P.str < req ? 'bad' : '']);
  if (d.dex) L.push(['Dexterity modifier', String(d.dex)]);
  if (d.med) L.push(['Meditation', '−' + Math.round(d.med * 100) + '% mana regeneration']);
  if (it.cond !== undefined && SF.WEARABLE(it.id)) L.push(['Durability', Math.max(0, Math.round(it.cond)) + ' / ' + (it.maxc || 100) + (it.cond <= 0 ? ' · broken' : it.cond < .2 * (it.maxc || 100) ? ' · badly worn' : ''), it.cond <= 0 ? 'bad' : it.cond < .2 * (it.maxc || 100) ? 'warn' : '']);
  if (d.fam || w || it.quality === 'exceptional') L.push(['Quality', (EQ.QUALITY[it.quality] || EQ.QUALITY.normal).n]);   // CRAFT-03: any product can be exceptional
  if (it.creatorName && (it.quality === 'exceptional' || it.maker)) L.push(['Crafted by', it.creatorName]);
  if (SF.WORK_TOOLS[it.id] && !d.stack) L.push(['Uses', SF.toolUses(it) + ' / ' + SF.toolMaxUses(it)]);
  if (it.venom) L.push(['Venom', '×' + it.venom.charges]);
  const v = d.fam ? EQ.value(it) : (SF.PRICES[it.id] || 0) * (it.qty || 1); if (v) L.push(['Estimated value', v + ' gold']);
  if (!d.trade) L.push(['Protected', 'stays with you when you die']);
  return L;
}
/* comparison with what is worn in the same slot: green better, red worse; less weight counts as better */
function compareLines(it) {
  const d = SF.ITEMS[it.id]; if (!P || !d || !d.slot || !EQ.SLOT[d.slot]) return '';
  const cur = P.equip[d.slot]; if (cur === it) return '';
  const row = (k, dv, goodUp) => { if (Math.abs(dv) < .05) return ''; const good = goodUp ? dv > 0 : dv < 0; return `<span class="${good ? 'up' : 'dn'}">${k} ${sgn(dv)}</span>`; };
  let h = '';
  if (d.slot === 'weapon') { const a = SF.weaponOf(it), b = cur ? SF.weaponOf(cur) : SF.WEAPONS.unarmed; if (a && b) { const ia = SF.itemDamage(it, { hideMagic: !!it.unid }), ib = cur ? SF.itemDamage(cur, { hideMagic: !!cur.unid }) : null; h += row('avg damage', ia.avg - (ib ? ib.avg : (b.dmg[0] + b.dmg[1]) / 2), true) + row('swing s', a.int - b.int, false); } }
  else if (d.cat === 'shield') h += row('shield AR', EQ.shieldAR(it) - (cur ? EQ.shieldAR(cur) : 0), true);
  else if (d.cat !== 'jewelry') h += row('protection', EQ.protection(it, it.unid) - (cur ? EQ.protection(cur, cur.unid) : 0), true);
  h += row('weight', SF.itemWt(it) - (cur ? SF.itemWt(cur) : 0), false);
  const dx = (d.dex || 0) - (cur ? SF.ITEMS[cur.id].dex || 0 : 0); if (dx) h += row('Dexterity', dx, true);
  const md = ((d.med || 0) - (cur ? SF.ITEMS[cur.id].med || 0 : 0)) * 100; if (Math.abs(md) >= 1) h += row('meditation penalty %', md, false);
  if (d.slot === 'weapon' && EQ.twoHanded(it) && P.equip.shield) h += `<span class="dn">frees the off hand (${esc(SF.itemName(P.equip.shield))})</span>`;
  return h ? `<div class="cmp"><span class="note">vs ${cur ? esc(SF.itemName(cur)) : 'empty ' + EQ.SLOT[d.slot].n.toLowerCase()}:</span>${h}</div>` : '';
}
function itemTip(it, o) {
  o = o || {}; const d = SF.ITEMS[it.id]; const title = (it.qty > 1 ? it.qty + ' × ' : '') + (d && (d.fam || it.quality === 'exceptional') ? EQ.fullName(it) : SF.itemName(it));
  const rg = SF.RARES.DROPS.grade(it);   // a rare's tier: its name's colour, and in words under it
  const cls = rg ? ['', 'q-rare', 'q-vrare', 'q-urare'][rg] : it.quality === 'exceptional' ? 'q-exc' : d && d.rare ? 'q-rare' : '';
  let h = `<div class="baghead">${bagIcon(it, o.icon || 48)}<span class="tiptitle ${cls}">${esc(title)}</span></div>${rg ? `<div class="note tier">${esc(SF.RARES.DROPS.gradeName(it))}</div>` : ''}<div class="tipkv">`;
  for (const [k, v, c] of tipLines(it)) h += `<span>${esc(k)}</span><span class="${c || ''}">${esc(v)}</span>`;
  h += '</div>'; if (d && d.flavor) h += `<div class="note" style="margin-top:4px;font-style:italic">${esc(d.flavor)}</div>`;   // a keepsake's line (Hearthwake)
  if (it.rhue && rg) h += '<div class="note" style="margin-top:4px;font-style:italic">A colour no dyer can make. It never wears out. (A rare: never made, never sold by a keeper.)</div>';
  if (it.blessed === true) h += `<div class="note blessed" style="margin-top:4px">${esc(SF.BLESS.LINE)}</div>`;
  { const f = SF.RARES.DROPS.foundLine(it); if (f) h += `<div class="note foundby" style="margin-top:4px">${esc(f)}</div>`; }
  if (o.compare !== false) h += compareLines(it);
  return h;
}
/* the backpack's hover tooltip and selected card keep their old structure (.baghead + spans) with the richer content */
bagStats = it => itemTip(it, { icon: 56 });
/* a preview of an item that does not exist yet (vendor stock, a recipe's result) without spending an item id */
const previewItem = (id, o) => { const d = SF.ITEMS[id]; if (!d) return null; if (d.fam) return Object.assign({ uid: 0, id, qty: 1 }, EQ.fields(id, o || { origin: 'npc' })); return Object.assign({ uid: 0, id, qty: (o && o.qty) || 1 }, SF.WEARABLE(id) && !d.stack ? { cond: 100, maxc: 100 } : {}); };
function tipItem(key) {
  const i = key.indexOf(':'), k = key.slice(0, i), v = key.slice(i + 1); if (!P) return null;
  if (k === 'pack') return findU(P.pack, v); if (k === 'bank') return findU(P.bank, v); if (k === 'eq') return P.equip[v];
  if (k === 'loot') return P.lootOpen && P.lootOpen.cont ? findU(P.lootOpen.cont, v) : null;
  if (k === 'shop') return previewItem(v);
  if (k === 'craft') { const [rid, mat, sec] = v.split('|'); const r = SF.RECIPE[rid]; if (!r) return null; const pl = SF.craftPlan(P, P.pack, r, mat || undefined, sec || undefined); return SF.craftOutputs(P, pl, false, {}, true)[0]; }
  return null;
}
const ITIP = { key: null, pin: false };
function showTip(key, x, y, pin) {
  const it = tipItem(key), el = $('#itip'); if (!it) return hideTip(); ITIP.key = key; ITIP.pin = !!pin;
  el.innerHTML = itemTip(it) + (pin ? '<div class="note" style="margin-top:4px">Tap elsewhere to close</div>' : ''); el.hidden = false;
  const w = el.offsetWidth, h = el.offsetHeight; let L = x + 16, T = y + 12; if (L + w > VW - 6) L = Math.max(6, x - w - 12); if (T + h > VH - 6) T = Math.max(6, VH - h - 6);
  el.style.left = L + 'px'; el.style.top = T + 'px';
}
function hideTip() { ITIP.key = null; ITIP.pin = false; const el = $('#itip'); if (el) el.hidden = true; }
// hover: see src/hud-ui.js (v0.29) — one delayed tooltip for every [data-tip], backpack tiles included
document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && ITIP.key && !ITIP.pin) { const el = $('#itip'); const w = el.offsetWidth, h = el.offsetHeight; let L = e.clientX + 16, T = e.clientY + 12; if (L + w > VW - 6) L = Math.max(6, e.clientX - w - 12); if (T + h > VH - 6) T = Math.max(6, VH - h - 6); el.style.left = L + 'px'; el.style.top = T + 'px'; } });
// touch: tapping an item name (data-tip without an action) pins its tooltip; the next tap anywhere closes it
document.addEventListener('click', e => { const t = e.target.closest('[data-tip]'); if (t && !t.closest('[data-a]') && !t.closest('.bagcell')) { const r = t.getBoundingClientRect(); if (ITIP.key === t.dataset.tip && ITIP.pin) hideTip(); else showTip(t.dataset.tip, r.left, r.bottom, true); return; } if (ITIP.pin && !e.target.closest('#itip')) hideTip(); }, true);

/* ---------- the Character window (v0.64): paper doll, all 18 slots in anatomical groups, key numbers, Details ----------
   Gear, Equip and the old Character page are one window. The menu, the C key and every old entry point open it. */
const EQW = { sel: null, sig: '', html: '' };
// left: armour from head to feet; right: what is worn over and under it, neck to legs; below: the hands and the small pieces
const EQ_LEFT = ['head', 'neck', 'chest', 'arms', 'hands', 'legs', 'feet'], EQ_RIGHT = ['necklace', 'cloak', 'robe', 'tunic', 'shirt', 'belt', 'trousers'], EQ_BOTTOM = ['weapon', 'ring', 'bracelet', 'shield'];
function toggleEqWin(force) { SETTINGS.eqOpen = force === undefined ? !SETTINGS.eqOpen : !!force; saveSettings(); if (!SETTINGS.eqOpen) { EQW.sel = null; hideTip(); } snd(SETTINGS.eqOpen ? 'ui.open' : 'ui.close'); renderEqWin(true); }
function eqSlotHtml(s) {
  const it = P.equip[s], S = EQ.SLOT[s]; let inner, cls = 'eqs eqs-' + s, tip = '';
  const twoGhost = s === 'shield' && !it && EQ.twoHanded(P.equip.weapon);
  const big = s === 'weapon' || s === 'shield';
  if (it) {
    inner = bagIcon(it, big ? 40 : 34); tip = ` data-tip="eq:${s}"`;
    if (it.cond !== undefined && SF.WEARABLE(it.id)) { const f = cl(it.cond / (it.maxc || 100), 0, 1); inner += `<em class="dur" style="width:${Math.round(f * 100)}%;background:${f <= 0 ? '#e04838' : f < .2 ? '#f0a040' : '#6fc070'}"></em>`; if (f <= 0) cls += ' broken'; else if (f < .2) cls += ' worn'; }
  } else if (twoGhost) { inner = `<span class="two">${bagIcon(P.equip.weapon, 30)}<small>2H</small></span>`; cls += ' twohand'; }
  else inner = eqSvg(s, '#d8c49a', 24, .3);
  if (EQW.sel === s) cls += ' on';
  return `<button class="${cls}" data-a="eqsel" data-s="${s}" data-drop="eq:${s}"${it ? ` data-drag="eq:${s}"` : ''}${tip} aria-label="${esc(S.n + (it ? ': ' + SF.itemName(it) : twoGhost ? ': held by the two-handed weapon' : ': empty'))}" aria-pressed="${EQW.sel === s}" aria-haspopup="dialog" title="${esc(S.n)}">${inner}</button>`;
}
const encCls = en => en.stage >= 2 ? 'bad' : en.stage === 1 ? 'warn' : '';
/* the damage the Character window shows: the wielded item's own range (quality, metal, identified magic, wear), then your skills, as SF.rawDamage applies them */
function yourDmg(w) { const it = P.equip.weapon, sc = SF.damageScale({ tactics: sv('tactics'), anatomy: sv('anatomy'), str: P.str });
  if (it && SF.weaponOf(it) === w) { const dm = SF.itemDamage(it, { hideMagic: !!it.unid }); return [Math.floor(dm.worn[0] * sc), Math.floor(dm.worn[1] * sc)]; } return dmgRange(w, sc); }
/* the main view: the three attributes (owner, 2026-12-24: seen without opening Details), then armor rating, the equipped weapon's damage, carried weight */
function eqKeyStats() {
  const e = EQ.effective(P, { hideUnid: true }), en = encumb(), w = wDef(), [lo, hi] = yourDmg(w), mag = magicArmor(P);
  const t = (k, lab, v, sub, c) => `<div class="cstat cstat-${k} ${c || ''}"><small>${lab}</small><b>${v}</b><span>${sub}</span></div>`;
  const a = (lab, v, c) => `<span class="${c || ''}"><small>${lab}</small><b>${v}</b></span>`;
  return `<div class="cattr" title="Strength, Dexterity, Intelligence">${a('STR', P.str)}${a('DEX', e.dexMod ? e.dex : P.dex, e.dexMod ? 'warn' : '')}${a('INT', P.int)}</div><div class="cstats">${t('ar', 'Armor', f1w(e.ar) + (mag ? `<i>+${mag}</i>` : ''), mag ? 'with magic armor' : 'rating')}${t('dmg', 'Damage', lo + '–' + hi, esc(weaponLabel(P)))}${t('wt', 'Carried', f1w(en.wt), '/ ' + f1w(en.cap) + (en.stage ? ' · ' + esc(en.n.toLowerCase()) : ''), encCls(en))}</div>`;
}
/* Details: every other value the game keeps for the character, and the attribute locks */
function eqStatsHtml() {
  const e = EQ.effective(P, { hideUnid: true }), en = encumb(), w = wDef(), [lo, hi] = yourDmg(w);
  const kv = (k, v, c) => `<span>${k}</span><span class="${c || ''}">${v}</span>`, shrine = SHRINES.find(s => s.id === P.bound);
  return `<div class="eqstat">${kv('Title', esc(SF.CREATION.title(P)) + ' ' + btn('deedpage', 'Deeds'))}${kv('Health', Math.floor(P.hp) + ' / ' + SF.maxHp(P))}${kv('Stamina', Math.floor(P.stam) + ' / ' + SF.maxStam(P))}${kv('Mana', Math.floor(P.mana) + ' / ' + SF.maxMana(P))}`
    + kv('Armor rating', `<b>${f1w(e.ar)}</b>${magicArmor(P) ? ' +' + magicArmor(P) + ' magic' : ''}`) + kv('Weapon', esc(weaponLabel(P)) + ` · ${lo}–${hi} dmg`) + kv('Weapon family', esc(w.fam) + ' · base ' + w.dmg.join('–') + ' · reach ' + w.reach + ' m') + kv('Attack speed', swingDelayOf(P, w).toFixed(2) + ' s per swing') + (w.proc ? kv('Automatic', esc(SF.PROC.DEFS[w.proc].n)) : '')
    + kv('Equipment weight', f1w(e.eqWt)) + kv('Carried', `${f1w(en.wt)} / ${f1w(en.cap)}`, encCls(en)) + kv('Encumbrance', `${en.n} (${Math.round(en.ratio * 100)}%)`, encCls(en))
    + statRowsHtml() + kv('Attribute total', `${SF.STATS.total(P)} / ${SF.STAT_CAP}`) + (e.dexMod ? kv('Dexterity now', `${e.dex} <span class="note">(${P.dex} ${e.dexMod})</span>`, 'warn') : '')
    + kv('Dexterity penalty', e.dexMod ? String(e.dexMod) : 'none') + kv('Meditation', e.med ? `−${Math.round(e.med * 100)}% mana regeneration` : 'unhindered', e.med ? 'warn' : '')
    + (e.broken.length ? kv('Broken', e.broken.map(s => EQ.SLOT[s].n).join(', ') + ' · repair them', 'bad') : '')
    + kv('Bound shrine', esc(shrine ? shrine.n : 'Unbound')) + kv('Skills', f1(SF.totalSkill(P)) + ' / 700.0') + '</div>'
    + '<p class="note eqlocks">Attributes grow as you use your skills (up to 100 each, 225 together). ▲ raise · ■ hold · ▼ lower: only a Raise attribute grows, and at 225 a gain takes a point from an attribute set to Lower.</p>';
}
/* the 3D paper doll (Stage 4): a canvas the world's own figure is drawn into; repainted while sheets are still loading */
const paperdollOk = () => typeof paintPlayerDoll === 'function' && !(typeof H3 !== 'undefined' && H3.off) && typeof HERO3D !== 'undefined';
const dollSig = () => JSON.stringify([SF.CREATION.lookKey(P.look), !!P.ghost, Object.keys(P.equip || {}).sort().map(k => { const i = P.equip[k]; return i ? [k, i.id, i.material, i.sec, i.dye] : null; })]);
/* the painted paper doll (src/paperdoll.js): the creation portrait wearing the gear; the 3D figure stays beside it, small, as the world view */
const paintedOk = () => typeof pdPaint === 'function' && !!SF.PAPERDOLL_ART && !!SF.CREATION_ART;
function paintEqPainted() {
  const cv = $('#eqpaint'); if (!cv) return; const look = typeof disguiseShownLook === 'function' ? disguiseShownLook() : P.look;   // a disguise kit's face shows here too
  let ok = false; try { ok = pdPaint(cv, { look, equip: P.equip, ghost: !!P.ghost }, paintEqPainted); } catch (e) { ok = false; }
  cv.title = ok && cv.dataset.missing ? 'Not painted yet: ' + cv.dataset.missing : '';
}
function paintEqDoll(tries) {
  if (!tries) paintEqPainted();
  clearTimeout(EQW.pdT); const cv = $('#eqpd'); if (!cv) return; let r = 0; try { r = paintPlayerDoll(cv); } catch (e) { r = 0; }
  if (r === 1 && (tries || 0) < 40) EQW.pdT = setTimeout(() => paintEqDoll((tries || 0) + 1), 150);
}
function renderEqWin(force) {
  const el = $('#eqwin'); if (!el) return;
  const open = !!(P && SETTINGS.eqOpen && !SCREEN); document.body.classList.toggle('eqopen', open);
  if (!open) { EQW.auto = null; if (!el.hidden) { el.hidden = true; EQW.html = ''; if (typeof winClosed === 'function') winClosed('eqwin'); } return; }
  const fine = typeof FINE !== 'undefined' && FINE.matches, det = !!SETTINGS.charDetails;
  let h = `<div class="eqh sfh" data-eqmove><div class="eqname"><b>${esc(P.name)}</b><span class="note">${esc(SF.CREATION.title(P))}</span></div><button class="gtog war${P.war ? ' on' : ''}" data-a="war" aria-pressed="${!!P.war}" title="War / peace mode (Tab)">${P.war ? 'War' : 'Peace'}</button><button class="x" data-a="eqclose" aria-label="Close character">×</button></div><div class="eqb">`;
  h += `<div class="eqdoll"><div class="eqcol eqcol-l" role="group" aria-label="Armour">${EQ_LEFT.map(eqSlotHtml).join('')}</div><div class="eqfig" data-drop="eq:auto">${(gearOn() && gearDollSrc(P)) ? `<img class="gdoll" src="${gearDollSrc(P)}" alt="${esc(P.name)} in the equipment worn" draggable="false">` : paintedOk() ? `<canvas class="pdpaint" id="eqpaint" width="300" height="420" role="img" aria-label="${esc(P.name)} wearing the equipment shown" data-sig="${esc(dollSig())}"></canvas>${paperdollOk() ? `<canvas class="pdoll pdmini" id="eqpd" width="64" height="96" role="img" aria-label="${esc(P.name)} as seen in the world"></canvas>` : ''}` : paperdollOk() ? `<canvas class="pdoll" id="eqpd" width="64" height="96" role="img" aria-label="${esc(P.name)} wearing the equipment shown" data-sig="${esc(dollSig())}"></canvas>` : `<i class="doll"></i>`}${P.ghost ? '<span class="note">ghost</span>' : ''}</div><div class="eqcol eqcol-r" role="group" aria-label="Clothing and neck">${EQ_RIGHT.map(eqSlotHtml).join('')}</div>`;
  h += `<div class="eqside"><div class="eqrow" role="group" aria-label="Hands and jewellery">${EQ_BOTTOM.map(eqSlotHtml).join('')}</div>${eqKeyStats()}</div></div>`;
  h += `<button class="eqdetb" data-a="chardetails" aria-expanded="${det}">${det ? '▾' : '▸'} Details</button>`;
  if (det) h += `<div class="eqdet">${eqStatsHtml()}</div>`;
  h += `<p class="note eqhint">${fine ? 'Click a slot to compare and change · drag between the backpack and the slots · double-click to equip or remove' : 'Tap a slot to compare and equip · hold and drag between the backpack and the slots'}</p></div>`;
  if (!force && h === EQW.html && !el.hidden) return; EQW.html = h;
  const ae = document.activeElement, keep = ae && el.contains(ae) && ae.dataset ? [ae.dataset.a, ae.dataset.s, ae.dataset.k] : null;
  const b = el.querySelector('.eqb'), st = b ? b.scrollTop : 0, appear = el.hidden; el.innerHTML = h; el.hidden = false; const nb = el.querySelector('.eqb'); if (nb) nb.scrollTop = st;
  if (keep && keep[0]) { const q = el.querySelector(`[data-a="${keep[0]}"]${keep[1] ? `[data-s="${keep[1]}"]` : ''}${keep[2] ? `[data-k="${keep[2]}"]` : ''}`); if (q) q.focus({ preventScroll: true }); }
  paintEqDoll(0); placeEqWin(); if (appear && typeof winOpened === 'function') winOpened('eqwin');
}
/* the phone's safe area (iPhone camera island, rounded corners, home bar): read once from a probe, again on resize / rotation */
const SAFE = { t: 0, r: 0, b: 0, l: 0, ok: false };
function readSafe() {
  let pr = document.getElementById('sfsafe');
  if (!pr) { pr = document.createElement('div'); pr.id = 'sfsafe'; pr.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(pr); }
  const cs = getComputedStyle(pr), n = v => parseFloat(v) || 0;
  SAFE.t = n(cs.paddingTop); SAFE.r = n(cs.paddingRight); SAFE.b = n(cs.paddingBottom); SAFE.l = n(cs.paddingLeft); SAFE.ok = true;
}
/* the window stays inside the safe area, so the camera island never covers the left slot column; its title bar stays reachable */
function placeEqWin() {
  const el = $('#eqwin'); if (!SAFE.ok) readSafe(); const k = uiScale();
  el.style.maxHeight = Math.max(200, (VH - SAFE.t - SAFE.b - 8) / k) + 'px';
  let w = (el.offsetWidth || 300) * k, h = (el.offsetHeight || 300) * k;
  const p = (SETTINGS.winRemember !== false && SETTINGS.eqPos) || EQW.tmp || eqDefaultPos(w, h);
  /* QA-434 W3: online, the bar sits over the top (wide screens) or bottom (narrow ones): a window under it keeps its title bar clear */
  let top = SAFE.t, bot = SAFE.b; const ob = document.getElementById('owbar'), obr = ob && !ob.hidden ? ob.getBoundingClientRect() : null;
  const px = cl(p.x, SAFE.l + 4, Math.max(SAFE.l + 4, VW - SAFE.r - w - 4));
  if (obr && obr.height && px < obr.right && px + w > obr.left) {
    if (obr.top < VH / 2) top = Math.max(top, obr.bottom + 2); else bot = Math.max(bot, VH - obr.top + 2);
    el.style.maxHeight = Math.max(200, (VH - top - bot - 8) / k) + 'px'; w = (el.offsetWidth || 300) * k; h = (el.offsetHeight || 300) * k;
  }
  const x0 = SAFE.l + 4, y0 = top + 4, x1 = VW - SAFE.r - w - 4, y1 = VH - bot - h - 4;
  const x = cl(p.x, x0, Math.max(x0, x1)), y = cl(p.y, y0, Math.max(y0, y1));
  el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
}
/* first placement (UX-07/UX-09): where it covers the least that matters (src/ui-shell.js winSlot): not the player, the minimap, the action buttons or
   the other window; the status frame, event log and controls hint as little as possible. Chosen once per opening, so it does not jump about. */
function eqDefaultPos(w, h) {
  if (EQW.auto) return EQW.auto;
  const pn = $('#panel'), other = pn && !pn.hidden && (PANEL === 'bag' || PANEL === 'journal');
  let s = winSlot(w, h, other ? ['panel'] : []);
  if (other && s.hs > 0) {
    if (winSideBySide()) {   // a landscape phone or the Handheld size keeps both (drag between them): the doll takes the left edge and the backpack is placed again beside it (src/ui-shell.js panelDefault)
      s = { x: SAFE.l + 4, y: Math.max(SAFE.t + 4, VH - SAFE.b - 4 - h) }; pn._pos = null; setTimeout(() => { if (typeof placePanel === 'function') placePanel(true); }, 0);
    } else { closePanel(); s = winSlot(w, h, []); }   // no free place beside the backpack: the two take turns
  }
  return EQW.auto = { x: s.x, y: s.y };
}
/* the window moves by its title bar and remembers where it was put (Options → Interface can turn either off) */
{ let mv = null;
  document.addEventListener('pointerdown', e => { const hd = e.target.closest('[data-eqmove]'); if (!hd || e.target.closest('button') || SETTINGS.winMove === false) return; const el = $('#eqwin'); const r = el.getBoundingClientRect(); mv = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top }; try { hd.setPointerCapture(e.pointerId); } catch (_) { } e.preventDefault(); });
  document.addEventListener('pointermove', e => { if (!mv || e.pointerId !== mv.id) return; const p = { x: Math.round(e.clientX - mv.dx), y: Math.round(e.clientY - mv.dy) }; if (SETTINGS.winRemember !== false) SETTINGS.eqPos = p; else EQW.tmp = p; placeEqWin(); if (typeof placeIpop === 'function') placeIpop(); });
  document.addEventListener('pointerup', e => { if (mv && e.pointerId === mv.id) { mv = null; saveSettings(); } });
  document.addEventListener('pointercancel', e => { if (mv && e.pointerId === mv.id) { mv = null; saveSettings(); } }); }
addEventListener('resize', () => { SAFE.ok = false; EQW.auto = null; if (SETTINGS.eqOpen) placeEqWin(); });
addEventListener('orientationchange', () => setTimeout(() => { SAFE.ok = false; EQW.auto = null; if (SETTINGS.eqOpen) placeEqWin(); }, 250));
/* called after every equipment change and from the HUD refresh: transient effective stats, the appearance-change hook, the window */
function eqChanged() { renderEqWin(true); if (PANEL === 'bag' || PANEL === 'gear') renderPanel(); }
function eqTick() {
  if (typeof pdTick === 'function') pdTick();
  EQ.refresh(P); const sig = EQ.signature(P);
  if (sig !== EQW.sig) { const first = !EQW.sig; EQW.sig = sig; if (!first) { const look = EQ.appearance(P); simEmit('AppearanceChanged', { actor: aidOf(P), layers: look.map(l => l.asset) }); try { dispatchEvent(new CustomEvent('sf:appearance', { detail: { actor: aidOf(P), layers: look } })); } catch (_) { } } }
  renderEqWin();
}

/* ---------- drag and drop (mouse: press and move; touch: hold, then move), double-click, right-click / long-press menu ---------- */
const DRAG = { on: false, src: null, ghost: null, x0: 0, y0: 0, id: null, hold: null, armed: false, kill: 0, touch: false };
function dragItemOf(src) { const [k, v] = src.split(':'); return k === 'eq' ? P.equip[v] : k === 'pack' ? findU(P.pack, v) : null; }
document.addEventListener('pointerdown', e => {
  if (!P || e.button > 0) return; const t = e.target.closest('[data-drag]'); if (!t) return;
  DRAG.src = t.dataset.drag; DRAG.x0 = e.clientX; DRAG.y0 = e.clientY; DRAG.id = e.pointerId; DRAG.touch = e.pointerType !== 'mouse'; DRAG.armed = !DRAG.touch; DRAG.on = false; DRAG.el = t;
  // Classic view: the bag does not scroll, so a touch drag starts at once (holding still still opens the item menu); the press brings the item to the front
  DRAG.classic = !!t.closest('.bagarea'); { const r = t.getBoundingClientRect(), k = r.width / (t.offsetWidth || r.width) || 1; DRAG.gx = (e.clientX - r.left) / k; DRAG.gy = (e.clientY - r.top) / k; }
  if (DRAG.classic) { DRAG.armed = true; const u = +t.dataset.u; bagFront(u); t.style.zIndex = 9999; }
  clearTimeout(DRAG.hold); if (DRAG.touch) DRAG.hold = setTimeout(() => { if (DRAG.on) return; DRAG.armed = true; DRAG.longpress = true; t.classList.add('lift'); }, 380);
});
document.addEventListener('pointermove', e => {
  if (!DRAG.src || e.pointerId !== DRAG.id) return; const d = Math.hypot(e.clientX - DRAG.x0, e.clientY - DRAG.y0);
  if (!DRAG.on) { if (!DRAG.armed) { if (d > 10) { clearTimeout(DRAG.hold); DRAG.src = null; } return; } if (d < 8) return;
    const it = dragItemOf(DRAG.src); if (!it) { DRAG.src = null; return; } DRAG.on = true; DRAG.longpress = false; hideTip(); hideCtx();
    const g = document.createElement('div'); g.className = 'dragghost'; g.innerHTML = bagIcon(it, 44); document.body.appendChild(g); DRAG.ghost = g; document.body.classList.add('dragging'); if (DRAG.el) DRAG.el.classList.add('dragsrc'); }
  const ox = DRAG.classic ? DRAG.gx * uiScale() : 22, oy = DRAG.classic ? DRAG.gy * uiScale() : 22;   // in the classic bag the item stays under the finger where it was picked up
  DRAG.ghost.style.left = e.clientX - ox + 'px'; DRAG.ghost.style.top = e.clientY - oy + 'px';
  document.querySelectorAll('.dropok').forEach(x => x.classList.remove('dropok')); const tg = dropTarget(e.clientX, e.clientY); if (tg) tg.el.classList.add('dropok');
  e.preventDefault();
}, { passive: false });
function dropTarget(x, y) {
  const el = document.elementFromPoint(x, y); if (!el) return null; const t = el.closest('[data-drop]'); if (t) return { el: t, key: t.dataset.drop };
  const pn = el.closest('#panel'); if (pn && PANEL === 'bag') return { el: pn, key: 'pack' }; return null;
}
function endDrag(e) {
  clearTimeout(DRAG.hold); if (DRAG.el) DRAG.el.classList.remove('lift');
  if (DRAG.el) DRAG.el.classList.remove('dragsrc');
  if (DRAG.on) { const tg = dropTarget(e.clientX, e.clientY); performDrop(DRAG.src, tg && tg.key, e.type === 'pointerup' ? { x: e.clientX, y: e.clientY } : null); DRAG.kill = performance.now() + 250; }
  else if (DRAG.classic && e.type !== 'pointerup') renderPanel();   // a cancelled press: back to the order the layout holds
  else if (DRAG.longpress && e.type === 'pointerup') { openCtx(DRAG.src, e.clientX, e.clientY); DRAG.kill = performance.now() + 350; }
  if (DRAG.ghost) DRAG.ghost.remove(); DRAG.ghost = null; document.body.classList.remove('dragging'); document.querySelectorAll('.dropok').forEach(x => x.classList.remove('dropok'));
  DRAG.on = false; DRAG.src = null; DRAG.longpress = false;
}
document.addEventListener('pointerup', e => { if (DRAG.src && e.pointerId === DRAG.id) endDrag(e); });
document.addEventListener('pointercancel', e => { if (DRAG.src && e.pointerId === DRAG.id) { DRAG.on = false; endDrag(e); } });
// a completed drag or long-press swallows the click that follows it
document.addEventListener('click', e => { if (performance.now() < DRAG.kill) { e.stopPropagation(); e.preventDefault(); } }, true);
/* every drop goes through the validated commands; outside a window it does nothing (no accidental world drop) and the item
   stays where it was. In the Classic bag a drop that is not a merge only moves the item there (presentation only). */
function performDrop(src, dst, at) {
  if (!P) return; if (!dst) { renderPanel(); return; } const [sk, sv0] = src.split(':'), [dk, dv] = dst.split(':');
  const classic = PANEL === 'bag' && bagStyle() === 'classic' && at;
  if (sk === 'pack' && dk === 'eq') { const it = findU(P.pack, sv0); if (!it) return; equipUid(it.uid, dv === 'auto' ? undefined : dv); }
  else if (sk === 'eq' && dk === 'pack') { const it = P.equip[sv0], u = it && it.uid; if (unequipTo(sv0) && classic && u) { bagLayoutSync(); bagDropAt(u, at.x, at.y); } }
  else if (sk === 'eq' && dk === 'eq' && dv !== sv0 && dv !== 'auto') log('That piece belongs in its own slot.', '#ffb070');
  else if (sk === 'pack' && dk === 'pack') { const a = findU(P.pack, sv0), b = dv && dv !== sv0 ? findU(P.pack, dv) : null;
    if (a && b && SF.canStack(a, b)) { if (ONW && ONW.items) owMerge(a.uid, b.uid);   // online: the server merges
      else { const r = EQ.mergeStacks(P.pack, { from: a.uid, into: b.uid }); if (r.ok) snd('ui.page'); } }
    else if (a && classic) bagDropAt(a.uid, at.x, at.y); }   // Classic view: a move inside the bag is presentation only
  renderPanel(); renderEqWin(true);
}
/* double-click (or double-tap): tracked by the item key, because a single click re-renders the cell under the pointer */
const DBL = { key: null, t: 0 };
const itemUsable = it => { const d = it && SF.ITEMS[it.id]; return !!d && (it.id === 'bandage' || d.use === 'consume' || d.use === 'eat'); };   // what the backpack's Use / Eat button takes
document.addEventListener('click', e => {
  if (!P || performance.now() < DRAG.kill) return; const t = e.target.closest('[data-drag]'), now = performance.now();
  // the first click may open a card that shifts the grid, so the second click counts by place and time, not by element
  const again = DBL.key && now - DBL.t < 420 && Math.hypot(e.clientX - DBL.x, e.clientY - DBL.y) < 12 && (!t || t.dataset.drag === DBL.key || !e.target.closest('[data-a]') || e.target.closest('.bagcard,.eqcard'));
  if (again) { const key = DBL.key; DBL.key = null; e.stopPropagation(); e.preventDefault(); itemDouble(key); return; }
  const it = t && dragItemOf(t.dataset.drag);   // worn pieces, wearable items and things to use (food, potions, bandages) answer a double-click; a second click on anything else closes its card as before
  if (!t || !it || (t.dataset.drag.startsWith('pack:') && !SF.ITEMS[it.id].slot && !itemUsable(it))) { DBL.key = null; return; } DBL.key = t.dataset.drag; DBL.t = now; DBL.x = e.clientX; DBL.y = e.clientY;
}, true);
function itemDouble(key) {
  const [k, v] = key.split(':');
  if (k === 'pack') { const it = findU(P.pack, v); if (it && SF.ITEMS[it.id].slot) { equipUid(it.uid); bagUid = null; renderPanel(); }
    else if (it && itemUsable(it)) { const d = { id: it.id, u: it.uid }; bagUid = null; if (typeof ONW !== 'undefined' && ONW) owUse(d.id, d.u); else ACT.useitem(d); if (typeof closeItemPop === 'function') closeItemPop(); renderPanel(); } }   // owner 2026-12-19: double-click an item uses it (eat, drink, bandage), as its Use / Eat button
  else if (k === 'eq') { unequipTo(v); EQW.sel = null; renderEqWin(true); }
  refreshHud();
}
document.addEventListener('contextmenu', e => { const t = e.target.closest('[data-drag]'); if (!t || !P) return; e.preventDefault(); openCtx(t.dataset.drag, e.clientX, e.clientY); });
function openCtx(src, x, y) {
  const [k, v] = src.split(':'); const it = dragItemOf(src); if (!it) return; const d = SF.ITEMS[it.id]; let b = '';
  if (k === 'pack') { if (d.slot) b += btn('equip', 'Equip', { u: it.uid }); if (d.use === 'consume' || d.use === 'eat') b += btn('useitem', d.use === 'eat' ? 'Eat' : 'Use', d.use === 'eat' ? { id: it.id, u: it.uid } : { id: it.id });
    if ((d.deed || d.survey) && typeof hsBagBtn === 'function') b += hsBagBtn(it);   // MP-08h-02
    if (d.vendor && typeof vnBagBtn === 'function') b += vnBagBtn(it);   // UOR-4a
    if (it.id === SF.BLESS.DEED) b += dyebooksItemActions(it);
    if (d.stack && it.qty > 1) b += btn('split', 'Split half', { u: it.uid, q: Math.floor(it.qty / 2) }) + btn('split', 'Split off 1', { u: it.uid, q: 1 });
    if (d.stack && P.pack.items.some(o => o !== it && SF.canStack(o, it))) b += btn('mergekind', 'Merge stacks', { u: it.uid }); }
  else b += btn('uneq', 'Remove', { s: v });
  if (SF.WEARABLE(it.id) && it.cond !== undefined && it.cond < (it.maxc || 100)) b += btn('repair', 'Repair', { u: it.uid });
  if (d.trade) b += btn('drop', it.qty > 1 ? 'Drop all' : 'Drop', { u: it.uid });
  const el = $('#ctxm'); el.innerHTML = `<div class="ctxh">${esc(SF.itemName(it))}</div>${b}`; el.hidden = false;
  el.style.left = Math.min(x, VW - el.offsetWidth - 6) + 'px'; el.style.top = Math.min(y, VH - el.offsetHeight - 6) + 'px';
}
function hideCtx() { const el = $('#ctxm'); if (el) el.hidden = true; }
document.addEventListener('click', e => { if (!e.target.closest('#ctxm') || e.target.closest('[data-a]')) setTimeout(hideCtx, 0); });

/* ---------- backpack: no slot limit, search, sort, filters, split and merge, a virtualized grid ---------- */
const BAG = { q: '', filter: 'All', rows: [0, 18], cols: 6, gridTop: 140 };
const BAG_FILTERS = { All: () => true, Weapons: d => d.cat === 'weapon' || !!d.wpn, Armor: d => d.cat === 'armor' || d.cat === 'shield' || !!d.legacy, Clothing: d => d.cat === 'clothing' || d.cat === 'jewelry',
  Resources: d => ['ore', 'metal', 'timber', 'hide', 'cloth', 'reagent', 'fitting', 'alch'].includes(d.cat), Consumables: d => ['potion', 'food', 'medic', 'ammo'].includes(d.cat), Tools: d => d.cat === 'tool', Other: d => !['weapon', 'armor', 'shield', 'clothing', 'jewelry', 'ore', 'metal', 'timber', 'hide', 'cloth', 'reagent', 'fitting', 'alch', 'potion', 'food', 'medic', 'ammo', 'tool'].includes(d.cat) };
const QUAL_RANK = { exceptional: 3, normal: 2, low: 1 };
const matKey = it => { const m = SF.matOf(it); return m ? EQ.matLabel(m) : '~'; };
const BAG_SORTS = { Category: null, Name: null, Quantity: (a, b) => b.qty - a.qty, Weight: (a, b) => SF.itemWt(b) - SF.itemWt(a), Material: (a, b) => matKey(a).localeCompare(matKey(b)),
  Quality: (a, b) => (QUAL_RANK[b.quality] || 0) - (QUAL_RANK[a.quality] || 0), Value: (a, b) => EQ.value(b) - EQ.value(a) };
const CELL_H = 62, CELL_W = 58, HEAD_H = 26, BAG_VIRT_MIN = 240;   // above this many stacks only the rows near the scroll position are drawn
function bagItems(all) {
  const q = all ? '' : BAG.q.trim().toLowerCase(), f = all ? BAG_FILTERS.All : BAG_FILTERS[BAG.filter] || BAG_FILTERS.All;
  const items = P.pack.items.filter(it => { const d = SF.ITEMS[it.id]; if (!d || !f(d)) return false; if (!q) return true; return (SF.itemName(it) + ' ' + (d.cat || '') + ' ' + (d.fam ? EQ.FAMILIES[d.fam].n + ' ' + matKey(it) : '')).toLowerCase().includes(q); });
  const cat = it => SF.ITEMS[it.id].cat || 'other', by = BAG_SORTS[bagSort];
  items.sort((a, b) => { if (bagSort === 'Category') { const c = cat(a).localeCompare(cat(b)); if (c) return c; } if (by) { const v = by(a, b); if (v) return v; } return SF.itemName(a).localeCompare(SF.itemName(b)) || a.uid - b.uid; });
  return items;
}
/* rows of the grid: group headers (category sort) and rows of up to BAG.cols cells, each with a known height */
function bagRows(items) {   // v0.68: one continuous grid; a category label is a small tile inside the flow, so a single-item category no longer takes a whole line
  const rows = [], tags = new Map(); let y = 0, cur = null, group;
  const cnt = {}; for (const it of items) { const c = SF.ITEMS[it.id].cat || 'other'; cnt[c] = (cnt[c] || 0) + 1; }
  const put = x => { if (!cur || cur.items.length >= BAG.cols) { cur = { items: [], y, h: CELL_H }; rows.push(cur); y += CELL_H; } cur.items.push(x); };
  for (const it of items) { const c = SF.ITEMS[it.id].cat || 'other';
    if (bagSort === 'Category' && c !== group) { group = c; if (cnt[c] > 1) { if (cur && cur.items.length >= BAG.cols - 1) cur = null; put({ head: c, n: cnt[c] }); } else tags.set(it, c); }   // a label never ends a row alone; a lone item carries its category as a small tag
    put(it); }
  return { rows, h: y, tags };
}
function bagCell(it, selected, tag) {   // v0.29: the tile carries its tooltip key; the information popup (src/hud-ui.js) replaces the inline card and per-tile copies
  return `<button class="bagcell" data-a="baginspect" data-u="${it.uid}" data-tip="pack:${it.uid}" data-drag="pack:${it.uid}" data-drop="pack:${it.uid}" aria-pressed="${selected === it}" aria-haspopup="dialog" aria-label="${esc(iname(it))}">${tag ? `<u class="bagtag">${esc(cap1(tag))}</u>` : ''}${bagIcon(it, 34)}<small>${esc(SF.itemName(it))}</small>${it.qty > 1 ? '<strong>' + it.qty + '</strong>' : ''}${it.cond !== undefined && SF.WEARABLE(it.id) && it.cond < .2 * (it.maxc || 100) ? `<em class="wornmark">${it.cond <= 0 ? 'broken' : 'worn'}</em>` : ''}</button>`;
}

/* ---------- Classic view (v0.64): the same backpack, items placed freely on a leather bag ----------
   Positions are presentation only. They live on this device, per character (localStorage 'shardfall.bagpos.v1.<character>'),
   never in the save or in an item, so switching views, equipping or reloading cannot change what is carried. A position is
   [x, y, z]: x and y run 0..1 across the free room of the bag (its size minus one item), so every item stays inside the bag
   at any window size or rotation; z is the stacking order (the last item touched is on top). */
const BAG_ITEM = 44, BAG_PAD = 11, BAGL = { key: null, pos: {}, z: 0, W: 320, H: 236, t: 0, tidyArm: 0 };
const BAGL_MAX = 5000, r4 = v => Math.round(cl(v, 0, 1) * 1e4) / 1e4;   // stored to 4 places, the same in memory and on disk
const bagStyle = () => SETTINGS.bagStyle === 'grid' ? 'grid' : 'classic';   // v0.91: Classic (the UO container) is the default
function bagLayoutKey() { return P ? 'shardfall.bagpos.v1.' + String(P.charId || P.name || 'player').slice(0, 80) : null; }
function bagLayoutLoad() {
  const k = bagLayoutKey(); if (k === BAGL.key) return; BAGL.key = k; BAGL.pos = {}; BAGL.z = 0; if (!k) return;
  let raw = null; try { raw = JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { raw = null; }
  if (!raw || typeof raw !== 'object' || !raw.p || typeof raw.p !== 'object') return;
  let n = 0; for (const [u, v] of Object.entries(raw.p)) { if (n >= BAGL_MAX) break; const uid = +u;
    if (!Number.isSafeInteger(uid) || uid <= 0 || !Array.isArray(v) || v.length < 3 || !v.every(Number.isFinite)) continue;   // a damaged entry is dropped; that item is placed again
    BAGL.pos[uid] = [r4(v[0]), r4(v[1]), Math.max(0, Math.floor(v[2]))]; BAGL.z = Math.max(BAGL.z, BAGL.pos[uid][2]); n++; }
}
function bagLayoutSave() { clearTimeout(BAGL.t); BAGL.t = setTimeout(bagLayoutWrite, 250); }
function bagLayoutWrite() { clearTimeout(BAGL.t); if (!BAGL.key) return; const p = {}; for (const [u, v] of Object.entries(BAGL.pos)) p[u] = [r4(v[0]), r4(v[1]), v[2]]; try { localStorage.setItem(BAGL.key, JSON.stringify({ v: 1, p })); } catch (_) { } }
addEventListener('pagehide', () => { if (BAGL.t) bagLayoutWrite(); });
/* px rectangle of a position in the last measured bag */
function bagRect(v) { const fw = Math.max(1, BAGL.W - BAG_ITEM), fh = Math.max(1, BAGL.H - BAG_ITEM); return [v[0] * fw, v[1] * fh]; }
/* a new or never placed item: the first free spot scanning from the top left; when the bag is full, the least covered spot.
   It always goes on top, so new loot is never hidden under older items. */
function bagPlace(uid, placed) {
  const fw = Math.max(1, BAGL.W - BAG_ITEM), fh = Math.max(1, BAGL.H - BAG_ITEM), step = BAG_ITEM + 4;
  const cols = Math.max(1, Math.floor(fw / step) + 1), rows = Math.max(1, Math.floor(fh / step) + 1);
  let best = null, bestN = Infinity;
  for (let r = 0; r < rows && bestN; r++) for (let c = 0; c < cols && bestN; c++) { const px = Math.min(fw, c * step), py = Math.min(fh, r * step);
    let n = 0; for (const q of placed) { const [qx, qy] = bagRect(q); if (Math.abs(qx - px) < BAG_ITEM - 6 && Math.abs(qy - py) < BAG_ITEM - 6) n++; }
    if (n < bestN) { bestN = n; best = [px, py]; } }
  let [px, py] = best || [0, 0]; if (bestN) { px = cl(px + (uid % 5) * 7, 0, fw); py = cl(py + (uid % 3) * 7, 0, fh); }
  return [r4(px / fw), r4(py / fh), ++BAGL.z];
}
/* match the layout to the backpack: forget items that are gone, place the ones that have no spot yet (in uid order, so the
   result does not depend on the sort), keep spots of items that are only worn for now */
function bagLayoutSync() {
  bagLayoutLoad(); let dirty = false; const here = new Set(P.pack.items.map(it => it.uid)); for (const s of EQ.SLOT_IDS) if (P.equip[s]) here.add(P.equip[s].uid);
  for (const u of Object.keys(BAGL.pos)) if (!here.has(+u)) { delete BAGL.pos[u]; dirty = true; }
  const placed = P.pack.items.filter(it => BAGL.pos[it.uid]).map(it => BAGL.pos[it.uid]);
  for (const it of P.pack.items.filter(it => !BAGL.pos[it.uid]).sort((a, b) => a.uid - b.uid)) { const v = bagPlace(it.uid, placed); BAGL.pos[it.uid] = v; placed.push(v); dirty = true; }
  if (BAGL.z > 1e6) { const all = Object.entries(BAGL.pos).sort((a, b) => a[1][2] - b[1][2]); all.forEach(([, v], i) => { v[2] = i + 1; }); BAGL.z = all.length; dirty = true; }
  if (dirty) bagLayoutSave();
}
function bagFront(uid) { const v = BAGL.pos[uid]; if (!v || v[2] === BAGL.z) return; v[2] = ++BAGL.z; bagLayoutSave(); }
/* Tidy (explicit, asks once more): every item in the current sort order, in rows; tighter rows when there are many */
function bagTidy() {
  bagLayoutLoad(); const items = bagItems(true), n = items.length; if (!n) return; const fw = Math.max(1, BAGL.W - BAG_ITEM), fh = Math.max(1, BAGL.H - BAG_ITEM);
  let step = BAG_ITEM + 4, cols, rows; for (; ; step--) { cols = Math.floor(fw / step) + 1; rows = Math.floor(fh / step) + 1; if (cols * rows >= n || step <= 10) break; }
  items.forEach((it, i) => { const c = i % cols, r = Math.floor(i / cols) % rows; BAGL.pos[it.uid] = [r4(c * step / fw), r4(r * step / fh), ++BAGL.z]; });
  bagLayoutSave();
}
function bagClassic(items, selected) {
  bagLayoutSync(); const show = new Set(items.map(it => it.uid));
  const list = P.pack.items.filter(it => show.has(it.uid)).sort((a, b) => BAGL.pos[a.uid][2] - BAGL.pos[b.uid][2]);
  let h = `<div class="bagarea" data-drop="pack" role="group" aria-label="Backpack, classic view: drag items anywhere; the last item touched lies on top">`;
  list.forEach((it, i) => { const v = BAGL.pos[it.uid];
    h += `<button class="bagitem${selected === it ? ' on' : ''}" data-a="baginspect" data-u="${it.uid}" data-tip="pack:${it.uid}" data-drag="pack:${it.uid}" data-drop="pack:${it.uid}" aria-pressed="${selected === it}" aria-haspopup="dialog" aria-label="${esc(iname(it))}" style="left:calc(${BAG_PAD}px + (100% - ${BAG_ITEM + 2 * BAG_PAD}px) * ${v[0].toFixed(4)});top:calc(${BAG_PAD}px + (100% - ${BAG_ITEM + 2 * BAG_PAD}px) * ${v[1].toFixed(4)});z-index:${i + 1}">${bagIcon(it, 40)}${it.qty > 1 ? '<strong>' + it.qty + '</strong>' : ''}${it.cond !== undefined && SF.WEARABLE(it.id) && it.cond < .2 * (it.maxc || 100) ? `<em class="wornmark">${it.cond <= 0 ? 'broken' : 'worn'}</em>` : ''}</button>`; });
  return h + '</div>';
}
/* the bag's measured size feeds placement; positions themselves are relative, so a resize never needs a redraw */
function bagMeasureArea() { const a = PANEL === 'bag' && document.querySelector('#panel .bagarea'); if (!a) return; const W = a.clientWidth - 2 * BAG_PAD, H = a.clientHeight - 2 * BAG_PAD; if (W > 60 && H > 60) { BAGL.W = W; BAGL.H = H; } }
/* drop inside the bag: move the item to where it was let go (presentation only: no command, no inventory version change) */
function bagDropAt(uid, x, y) {
  const a = document.querySelector('#panel .bagarea'), v = BAGL.pos[uid]; if (!a || !v) return false; const r = a.getBoundingClientRect(), k = r.width / (a.clientWidth || r.width) || 1;
  const fw = Math.max(1, a.clientWidth - 2 * BAG_PAD - BAG_ITEM), fh = Math.max(1, a.clientHeight - 2 * BAG_PAD - BAG_ITEM);
  v[0] = r4(((x - r.left) / k - BAG_PAD - (DRAG.gx || BAG_ITEM / 2)) / fw); v[1] = r4(((y - r.top) / k - BAG_PAD - (DRAG.gy || BAG_ITEM / 2)) / fh); v[2] = ++BAGL.z; bagLayoutSave(); return true;
}
const BAG_SVG = { grid: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M2 2h7v7H2zM11 2h7v7h-7zM2 11h7v7H2zM11 11h7v7h-7z" fill="currentColor"/></svg>',
  classic: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M7 2h6l-1 3h-4zM5 6h10q3 3 3 7 0 5-8 5t-8-5q0-4 3-7z" fill="currentColor"/></svg>',
  doll: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 1.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM5 9h10l1.5 5h-2.5l-1 5H7l-1-5H3.5z" fill="currentColor"/></svg>' };
function bagPanel2() {
  const all = P.pack.items, items = bagItems(), en = encumb(), gold = SF.count(P.pack, 'gold'), style = bagStyle();
  let h = `<div class="baginfo note">${all.length} stack${all.length === 1 ? '' : 's'} · ${carriedText()} · ${gold} gold${en.stage ? ' · <span class="' + (en.stage >= 2 ? 'warn' : '') + '">' + en.n.toLowerCase() + (en.stage >= 3 ? ': drop something to move' : en.stage === 2 ? ': no running' : '') + '</span>' : ''}</div>`;
  h += `<div class="encbar s${en.stage}" title="${en.n}"><i style="width:${Math.min(100, en.ratio / 1.25 * 100)}%"></i><b style="left:${.75 / 1.25 * 100}%"></b><b style="left:${100 / 1.25}%"></b></div>`;
  const tidy = style === 'classic' ? btn('bagtidy', performance.now() < BAGL.tidyArm ? 'Tap again to tidy' : 'Tidy', {}, performance.now() < BAGL.tidyArm ? 'on' : '') : '';
  h += `<div class="bagtools"><input id="bagq" type="search" placeholder="Search" value="${esc(BAG.q)}" autocomplete="off" aria-label="Search the backpack">${btn('bagmerge', 'Merge')}${tidy}</div>`;
  h += '<div class="bagsorts bagchips" role="toolbar" aria-label="Sort and filter"><span class="lab">' + (style === 'classic' ? 'Tidy by' : 'Sort') + '</span>' + Object.keys(BAG_SORTS).map(s => btn('bagsort', s, { s }, s === bagSort ? 'on' : '')).join('')
    + '<span class="lab sep">Show</span>' + Object.keys(BAG_FILTERS).map(f => btn('bagfilter', f, { f }, f === BAG.filter ? 'ac' : '')).join('') + '</div>';
  const selected = findU(P.pack, bagUid);   // v0.29: selection only highlights its tile; nothing is inserted above the grid, so it never moves
  if (style === 'classic') h += bagClassic(items, selected);
  else {
    const { rows, h: total, tags } = bagRows(items), [a, b] = items.length > BAG_VIRT_MIN ? BAG.rows : [0, 1e9];   // small packs draw every row
    let out = '', top = null;
    for (const r of rows) { if (r.y + r.h < a * CELL_H || r.y > b * CELL_H) continue; if (top === null) top = r.y;
      out += `<div class="bagrow" style="grid-template-columns:repeat(${BAG.cols},minmax(0,1fr))">${r.items.map(it => it.head ? `<b class="baggroup" data-n="${it.n}">${esc(cap1(it.head))}</b>` : bagCell(it, selected, tags.get(it))).join('')}</div>`; }
    h += `<div class="bagv" data-drop="pack" style="height:${total}px"><div class="bagwin" style="top:${top || 0}px">${out}</div></div>`;
  }
  const narrowed = !!BAG.q.trim() || BAG.filter !== 'All';   // QA-18 (PR #690): a search or a filter never reads as an empty backpack
  if (!items.length) h += `<p class="note bagnone">${all.length ? (BAG.q.trim() ? 'Nothing matches “' + esc(BAG.q.trim()) + '”' : 'Nothing under ' + esc(BAG.filter)) + ': ' + all.length + ' stack' + (all.length === 1 ? ' is' : 's are') + ' hidden by the ' + (BAG.q.trim() ? 'search' : 'filter') + '. ' + btn('bagclear', 'Show everything') : 'Your backpack is empty.'}</p>`;
  else if (narrowed && items.length < all.length) h += `<p class="note bagnone">Showing ${items.length} of ${all.length} stacks. ${btn('bagclear', 'Show everything')}</p>`;
  const vt = (k, t) => `<button class="vt${style === k ? ' on' : ''}" data-a="bagstyle" data-s="${k}" aria-pressed="${style === k}" title="${t}" aria-label="${t}">${BAG_SVG[k]}</button>`;
  return ['Backpack', h, `<span class="phx" role="group" aria-label="Backpack view">${vt('classic', 'Classic view')}${vt('grid', 'Grid view')}</span><button class="vt" data-a="eqwin" title="Character (C)" aria-label="Character">${BAG_SVG.doll}</button>`];
}
function bagActions2(it) {
  const d = SF.ITEMS[it.id]; let a = bagActions(it);
  if (d.stack && it.qty > 1) a = btn('split', 'Split half', { u: it.uid, q: Math.floor(it.qty / 2) }) + a;
  return a;
}
PANELS.bag = bagPanel2;
/* QA-18 (PR #690): the search words are for this look in the backpack: closing it clears them, so it never reopens looking empty
   (the Show filter chip stays, as it is always lit) */
{ const base = closePanel; closePanel = function () { if (PANEL === 'bag') BAG.q = ''; return base.apply(this, arguments); }; }
{ const base = openPanel; openPanel = function (k) { if (PANEL === 'bag' && k !== 'bag') BAG.q = ''; return base.apply(this, arguments); }; }
/* only the rows near the scroll position are in the page: re-render when the visible window moves */
function bagMeasure() {
  if (PANEL !== 'bag') return false; const pb = $('#panel .pb'), g = pb && pb.querySelector('.bagv'); if (!g) return false;
  const cols = Math.max(3, Math.floor((g.clientWidth + 4) / (CELL_W + 4))); const gt = g.getBoundingClientRect().top - pb.getBoundingClientRect().top + pb.scrollTop;
  const a = Math.max(0, Math.floor((pb.scrollTop - gt) / CELL_H) - 8), b = Math.ceil((pb.scrollTop - gt + pb.clientHeight) / CELL_H) + 8;   // 8 rows of slack each way
  const changed = cols !== BAG.cols || a !== BAG.rows[0] || b !== BAG.rows[1]; BAG.cols = cols; BAG.rows = [a, b]; return changed;
}
document.addEventListener('scroll', e => { if (PANEL === 'bag' && e.target && e.target.matches && e.target.matches('#panel .pb') && bagMeasure()) renderPanel(); }, true);
addEventListener('resize', () => { if (PANEL === 'bag' && bagMeasure()) renderPanel(); });
const baseRender = renderPanel;
renderPanel = function (top) {
  const ae = document.activeElement, id = ae && ae.id, pos = ae && ae.selectionStart, mid = !!ae && ae.type === 'number' && ae.value !== '' && ae.value !== (ae.dataset.g || ae.defaultValue);
  baseRender(top);
  if (PANEL === 'bag' && bagMeasure()) baseRender();                       // first open: measure, then draw the right window
  if (PANEL === 'bag') bagMeasureArea();
  if (id) { const el = document.getElementById(id); if (el && el !== document.activeElement) { el.focus(); if (el.type === 'number' && mid && el.value === ae.value) { el.type = 'text'; el.setSelectionRange(el.value.length, el.value.length); el.type = 'number'; }   /* half a number typed and kept: go on behind it */ else if (el.type === 'number') el.select();   /* a number box tells no caret: left alone it stood before the 0, and 300 typed there became 3000 gold (#734) */ else try { el.setSelectionRange(pos, pos); } catch (_) { } } }
};
document.addEventListener('input', e => { if (e.target && e.target.id === 'bagq') { BAG.q = e.target.value; BAG.rows = [0, BAG.rows[1] - BAG.rows[0]]; renderPanel(); } });

/* ---------- vendor, loot, bank and crafting rows: hover (or tap) an item name for the full tooltip ---------- */
// the row builders stay in game.js; tooltips attach to their item names after each render
const tipRows = () => {
  const pn = $('#panel'); if (!pn || pn.hidden || !P) return;
  const map = { loot: 'loot', bank: null, shop: 'shop' }; if (!(PANEL in map)) return;
  pn.querySelectorAll('.row').forEach(row => { const b = row.querySelector('[data-a]'); const nm = row.querySelector('.nm'); if (!b || !nm || nm.dataset.tip) return; const u = b.dataset.u, id = b.dataset.id;
    if (PANEL === 'loot' && u) nm.dataset.tip = 'loot:' + u; else if (PANEL === 'shop' && id) nm.dataset.tip = 'shop:' + id; else if (PANEL === 'shop' && u) nm.dataset.tip = 'pack:' + u;
    else if (PANEL === 'bank' && u) nm.dataset.tip = (b.dataset.a === 'wd' ? 'bank:' : 'pack:') + u; });
};
const baseRender2 = renderPanel; renderPanel = function (top) { baseRender2(top); try { tipRows(); } catch (_) { } };

/* ---------- crafting: the Armor category, its sub-families and material pickers ---------- */
const CRAFT_SUB = {};
const recMats = r => EQ.recipeMats(r) || (r.prim === 'metal' ? SF.METALS.map(a => a[0]) : null);
const matFor = r => { const ms = recMats(r); return ms ? (ms.includes(CUI.mat) ? CUI.mat : r.defMat) : null; };
const secFor = r => { const ss = EQ.recipeSecs(r); return ss ? (ss.includes(CUI.sec) ? CUI.sec : r.defSec) : null; };
rowStatus = function (r) {
  const p = SF.craftPlan(P, P.pack, r, matFor(r), secFor(r));
  if (p.sk < p.effMin) return ['needs ' + SF.SKILL[r.skill].n + ' ' + p.effMin, 'na'];
  if (p.missing.length) return ['missing inputs', 'miss'];
  const stn = craftStation(r); if (!stn.st) return [stn.short || 'at the ' + r.station, 'miss'];
  if (!toolState(r, stn.st).ok) return ['need ' + SF.ITEMS[r.tool].n.toLowerCase(), 'miss'];
  return [Math.round(p.chance * 100) + '%', 'ok'];
};
const matNote = r => r.prim === 'metal' ? '+ · any metal' : r.prim === 'hide' ? '+ · any hide' + (r.sec ? ', any stud metal' : '') : r.prim === 'wood' ? '+ · any wood' : r.fixedMat && r.fixedMat !== 'iron' ? ' · ' + EQ.matLabel(r.fixedMat) : '';
function craftPanel2() {
  if (!CUI) return null; const list = craftList();
  if (CUI.rid) return craftDetail2(SF.RECIPE[CUI.rid]);
  const cats = [...new Set(list.map(recipeCat))]; if (!CUI.cat || !cats.includes(CUI.cat)) CUI.cat = CUI.st === 'forge' ? 'Smelt' : CUI.st === 'anvil' ? 'Fittings' : cats[0];
  let h = `<div class="tabs">${cats.map(c => btn('ccat', c, { c }, c === CUI.cat ? 'ac' : '')).join('')}</div>`;
  let rows = list.filter(r => recipeCat(r) === CUI.cat);
  if (CUI.cat === 'Armor') { const subs = EQ.ARMOR_SUBS.filter(s => rows.some(r => r.sub === s)); if (!subs.includes(CRAFT_SUB[CUI.st])) CRAFT_SUB[CUI.st] = subs[0];
    h += `<div class="tabs subtabs">${subs.map(s => btn('csub', s, { s }, s === CRAFT_SUB[CUI.st] ? 'ac' : '')).join('')}</div>`; rows = rows.filter(r => r.sub === CRAFT_SUB[CUI.st]).sort((a, b) => a.min - b.min); }
  for (const r of rows) { const [st, cls] = rowStatus(r); const q = r.qty > 1 ? ` ×${r.qty}` : '';
    h += `<button class="crow ${cls}" data-a="crec" data-r="${r.id}">${rowIcon({ id: r.out, material: matFor(r) || undefined })}<span class="nm">${esc(recipeName(r))}${q}<br><span class="note">${SF.SKILL[r.skill].n} ${r.min}${matNote(r)}</span></span><span class="v">${esc(st)}</span><span class="chev">›</span></button>`; }
  return [(CUI.home && typeof FN_HOME_N !== 'undefined' && FN_HOME_N[CUI.st]) || STATION_N[CUI.st], h + `<p class="note">Failed attempts lose a quarter of each input, rounded up. Skill minimums are hard limits.</p>`];
}
function matButtons(r, list, cur, act, label) {
  return `<div class="note">${label}</div><div class="mats">${list.map(m => {
    const H = EQ.HIDES[m], M = SF.METAL[m], Wd = SF.WOOD && SF.WOOD[m];
    const resId = r.prim === 'hide' && act === 'cmat' ? EQ.hideItem(m) : M ? (act === 'csec' ? 'rivet' : SF.ingotId(m)) : Wd ? SF.logId(m) : null;
    const have = resId ? (act === 'csec' ? SF.countMat(P.pack, 'rivet', m) : SF.count(P.pack, resId)) : 0;
    const gate = act === 'csec' ? 0 : H ? H.gate : M ? M.smith : Wd ? Wd.work : 0, need = Math.max(r.min, gate), lock = act !== 'csec' && sv(r.skill) < need;
    const nm = H ? H.n : M ? M.n : Wd ? Wd.short : m, unit = act === 'csec' ? 'rivet' : H ? 'hide' : M ? 'ingot' : 'log';
    return `<button class="mat ${m === cur ? 'on' : ''} ${lock ? 'lk' : ''}" data-a="${act}" data-m="${m}"><i style="background:${EQ.matColor(m)}"></i>${esc(nm)}<small>${lock ? SF.SKILL[r.skill].n + ' ' + need : have + ' ' + unit + (have === 1 ? '' : 's')}</small></button>`; }).join('')}</div>`;
}
function craftDetail2(r) {
  const stn = craftStation(r), tool = toolState(r, stn.st), mats = recMats(r), secs = EQ.recipeSecs(r);
  CUI.mat = matFor(r) || CUI.mat; CUI.sec = secFor(r) || CUI.sec;
  const p = SF.craftPlan(P, P.pack, r, mats ? matFor(r) : null, secs ? secFor(r) : null), pct = pctText;   // v0.68.1: one formatter (src/game.js)
  const why = p.reason || (!stn.st ? stn.why : !tool.ok ? tool.t : ''), can = !why;
  let h = `<div class="tabs">${btn('cback', '‹ Back')}<b class="dt">${esc(recipeName(r))}</b><span class="note" style="margin-left:auto">${p.sk < p.effMin ? 'too hard' : pct(p.chance) + ' success' + (p.quality ? ' · ' + pct(p.perExc) + ' exceptional' : '')}</span></div>`;
  if (mats) h += matButtons(r, mats, matFor(r), 'cmat', r.prim === 'hide' ? 'Leather' : r.prim === 'wood' ? 'Wood' : 'Metal');
  if (secs) h += matButtons(r, secs, secFor(r), 'csec', 'Stud metal (rivets)');
  h += `<div class="mk">${can ? '' : `<p class="warn" style="margin:2px 0">${esc(cap1(why))}</p>`}<div class="row">${btn('cmake', 'Make 1', { n: 1 }, can ? 'ac' : '')}${btn('cmake', 'Make 5', { n: 5 })}<span class="step">${btn('cn', '−', { d: -1 })}<b>${CUI.n}</b>${btn('cn', '+', { d: 1 })}</span>${btn('cmake', 'Make ' + CUI.n, { n: CUI.n })}</div></div>`;
  h += '<div class="sec">Inputs per attempt</div>';
  for (const l of p.lines) { const nm = (l.mat ? SF.matName(l.mat) + ' ' : '') + SF.ITEMS[l.id].n.toLowerCase(); h += `<div class="row">${rowIcon({ id: l.id })}<span class="nm">${l.qty} × ${esc(nm)}</span><span class="v ${l.have < l.qty ? 'warn' : ''}">have ${l.have}${l.have < l.qty ? ' · need ' + (l.qty - l.have) : ''}</span></div>`; }
  if (r.tool) h += `<div class="row"><span class="nm">Tool</span><span class="v ${tool.ok ? '' : 'warn'}">${esc(tool.t)}${tool.it ? ' · 1 use per attempt' : ''}</span></div>`;
  h += `<div class="row"><span class="nm">Station</span><span class="v ${stn.st ? '' : 'warn'}">${stn.st ? (r.station === 'anvil' ? 'anvil, forge alongside ✓' : r.station + ' ✓') : esc(stn.why)}</span></div>`;
  const gateTxt = p.gate > r.min ? ` · ${EQ.matLabel(p.mat)} needs ${p.gate}` : '';
  h += `<div class="sec">Odds</div><div class="kv"><span>Skill</span><span class="${p.sk < p.effMin ? 'warn' : ''}">${SF.SKILL[r.skill].n} ${p.sk.toFixed(1)} · minimum ${r.min}${gateTxt}</span><span>Difficulty</span><span>${p.diff}</span><span>Success</span><span>${p.sk < p.effMin ? '—' : pct(p.chance)}</span>`;
  if (p.quality) h += `<span>Exceptional</span><span>${p.sk < p.effMin ? '—' : pct(p.perExc) + ' per attempt (' + pct(p.exc) + ' of successes)'}</span>`;
  h += `<span>On failure</span><span>lose ${p.lines.map(l => l.fail + ' ' + SF.ITEMS[l.id].n.toLowerCase()).join(', ')}${r.tool && tool.it ? ', 1 tool use' : ''}</span>`;
  const o = SF.craftOutputs(P, p, false, {}, true)[0], ox = p.quality ? SF.craftOutputs(P, p, true, {}, true)[0] : null, d = SF.ITEMS[r.out];
  let ot = `${o.qty > 1 ? o.qty + ' × ' : ''}${SF.itemName(o)}`;
  h += `<span>You make</span><span data-tip="craft:${r.id}|${p.mat || ''}|${p.sec || ''}">${esc(ot)}</span><span>Resulting weight</span><span>${f1w(SF.itemWt(o))}</span>`;
  if (d.fam && d.cat !== 'jewelry') h += `<span>${d.cat === 'shield' ? 'Shield AR' : 'Expected protection'}</span><span>${d.cat === 'shield' ? f1w(EQ.shieldAR(o)) : f1w(EQ.protection(o))}${ox ? ' (' + (d.cat === 'shield' ? f1w(EQ.shieldAR(ox)) : f1w(EQ.protection(ox))) + ' exceptional)' : ''}</span>`;
  if (o.omax) h += `<span>Durability</span><span>${o.omax}${ox && ox.omax !== o.omax ? ' (' + ox.omax + ' exceptional)' : ''}</span>`;
  if (d.str) h += `<span>Required Strength</span><span>${d.str}</span>`; if (d.dex) h += `<span>Dexterity</span><span>${d.dex}</span>`; if (d.med) h += `<span>Meditation</span><span>−${Math.round(d.med * 100)}%</span>`;
  h += `<span>Time</span><span>${SF.craftTime(r)} s each</span></div>`;
  if (p.quality && p.sk >= 100 && SF.QPROFILE[p.qp].mark) h += `<div class="row"><span class="nm">Maker's mark on exceptional pieces</span>${btn('cmark', P.cx.mark ? 'On' : 'Off', {}, P.cx.mark ? 'ac' : '')}</div>`;
  h += '<p class="note">A batch stops if you move, take damage, cancel or run short. Up to 20 attempts.</p>';
  return ['Crafting', h];
}
craftDetail = craftDetail2; PANELS.craft = craftPanel2;

/* ---------- actions ---------- */
Object.assign(ACT, {
  eqwin: () => openCharacter(), eqclose: () => toggleEqWin(false),
  eqsel: d => { if (EQW.sel === d.s && IPOP.key === 'slot:' + d.s) { closeItemPop(); return; } EQW.sel = d.s; renderEqWin(true); openItemPop('slot:' + d.s); },
  chardetails: () => { SETTINGS.charDetails = !SETTINGS.charDetails; saveSettings(); renderEqWin(true); snd('ui.page'); },
  bagfilter: d => { BAG.filter = d.f; BAG.rows = [0, 18]; renderPanel(); },
  bagclear: () => { BAG.q = ''; BAG.filter = 'All'; BAG.rows = [0, 18]; renderPanel(); const q = document.getElementById('bagq'); if (q) q.value = ''; },
  bagsort: d => { bagSort = d.s; BAG.rows = [0, 18]; renderPanel(); },
  bagstyle: d => { const k = d.s === 'grid' ? 'grid' : 'classic'; if (bagStyle() === k) return; SETTINGS.bagStyle = k; saveSettings(); BAG.rows = [0, 18]; if (typeof closeItemPop === 'function') closeItemPop(); renderPanel(true); snd('ui.page'); },
  bagtidy: () => { if (performance.now() < BAGL.tidyArm) { BAGL.tidyArm = 0; bagTidy(); snd('ui.page'); } else { BAGL.tidyArm = performance.now() + 3000; setTimeout(() => { if (PANEL === 'bag') renderPanel(); }, 3050); } renderPanel(); },
  split: d => { const r = EQ.splitStack(P.pack, { uid: d.u, qty: +d.q }); if (!r.ok) log(cap1(r.reason) + '.', '#ffb070'); renderPanel(); },
  mergekind: d => { const it = findU(P.pack, d.u); if (!it) return; for (const o of P.pack.items.slice()) if (o !== it && SF.canStack(o, it)) EQ.mergeStacks(P.pack, { from: o.uid, into: it.uid }); renderPanel(); },
  bagmerge: () => { const n = EQ.mergeAll(P.pack); log(n ? `Merged ${n} stack${n === 1 ? '' : 's'}.` : 'Nothing to merge.'); renderPanel(); },
  csub: d => { CRAFT_SUB[CUI.st] = d.s; renderPanel(true); snd('ui.page'); },
  csec: d => { CUI.sec = d.m; renderPanel(); } });
/* test hook additions (see tests/equipment-smoke) */
if (window.__SF) Object.assign(window.__SF, { BAGL, bagLayoutSync, bagLayoutWrite, bagTidy, bagStyle, EQ, toggleEqWin, renderEqWin, equipUid, unequipTo, EQW, BAG, openCraft, performDrop, eqTick, encumb, itemTip, tipItem, playerMove, SHOPS, get CRAFT_SUB() { return CRAFT_SUB; } });
