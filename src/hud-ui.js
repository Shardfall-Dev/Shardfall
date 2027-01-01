
/* ================= HUD UI (v0.29): item tooltips and popup, popup manager, the compact target frame =================
   UI state only. Nothing here changes item statistics or the save; every item change still goes through the existing ACT
   handlers and the validated SF.EQ commands. The five ideas the code keeps apart:
     selected inventory item   bagUid (game.js)       the highlighted backpack tile
     inspected inventory item  IPOP.key               the item whose information popup is open
     selected world entity     P.sel                  what the target frame shows
     active combat target      combatTarget()         P.armT, else P.sel, while the attack is armed (the armed swing never acquires)
     active interaction target interactTarget()       what Interact (E) would act on: the selection when it is in reach */

/* ---------- popup manager: one stack, Escape closes the top entry, outside taps close without reaching the world ---------- */
const UIPOP = { stack: [] };
function popOpen(id, close) { popDrop(id); UIPOP.stack.push({ id, close }); }
function popDrop(id) { const i = UIPOP.stack.findIndex(p => p.id === id); if (i >= 0) UIPOP.stack.splice(i, 1); }
function popClose(id) { const p = UIPOP.stack.find(q => q.id === id); if (p) { popDrop(id); p.close(); } }
const popTop = () => UIPOP.stack[UIPOP.stack.length - 1] || null;
/* Escape, QA-11 (PR #690): a spell held or being prepared, or a skill or throw waiting for its target, is what Escape means first,
   as in the classic client: the first press lets it go (the same Cancel, with its usual cost), even with the backpack, a popup or any
   window open; the next press closes those. A text field being typed in or a key being chosen keeps Escape for itself. */
function escTargeting(e) {
  if (!P || P.ghost || (e && e.target && e.target.matches && e.target.matches('input,select,textarea')) || (typeof kbListening === 'function' && kbListening())) return false;
  if (P.prep || P.held) { cancelCast(); return 'spell'; }
  if (typeof ONW !== 'undefined' && ONW) return false;   // online the server owns every other cursor
  if (PICKT && GT <= PICKT.until) { PICKT = null; log('Target cancelled.', '#a8a8a8'); return 'pick'; }
  if (AIM) { AIM = null; log('Target cancelled.', '#a8a8a8'); return 'aim'; }
  return false;
}
/* then the newest popup; the game's own handler (panels, screens, cancel, clear target) only sees it when none is open */
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !P) return;
  if (escTargeting(e)) { e.preventDefault(); e.stopImmediatePropagation(); if (typeof refreshHud === 'function') refreshHud(); return; }
  const top = popTop(); if (!top) return;
  e.preventDefault(); e.stopImmediatePropagation(); popDrop(top.id); top.close(); snd('ui.close');
}, true);
/* a press outside an open popup closes it; on the game world it does nothing else (no walk, no target, no attack) */
document.addEventListener('pointerdown', e => {
  if (!UIPOP.stack.length) return;
  const keep = e.target.closest('#ipop,#ctxm,#itip');
  if (keep) return;
  const onTile = e.target.closest('[data-a=baginspect],[data-a=eqsel]');   // another backpack tile or paper doll slot switches the popup on its click
  if (!onTile) for (const p of UIPOP.stack.slice()) if (p.id === 'ipop') popClose('ipop');
  if (e.target === cv || e.target.closest('#c')) { e.stopPropagation(); e.preventDefault(); CLICK_SWALLOW = performance.now() + 400; }
}, true);
let CLICK_SWALLOW = 0;
document.addEventListener('click', e => { if (performance.now() < CLICK_SWALLOW && (e.target === cv)) { e.stopPropagation(); e.preventDefault(); } }, true);

/* ---------- item tooltip (desktop hover, about 300 ms) ---------- */
const TIP_DELAY = 300;
const HOV = { t: 0, key: null, x: 0, y: 0, shown: null };
function tipCancel() { clearTimeout(HOV.t); HOV.t = 0; HOV.key = null; }
/* replaces the instant hover handlers of v0.25: one delayed tooltip for every [data-tip], backpack tiles included */
document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse' || DRAG.on) return; const t = e.target.closest('[data-tip]'); if (!t) return;
  if (t.contains(e.relatedTarget)) return;
  const key = t.dataset.tip; if (IPOP.key === key) return;
  if (ITIP.key === key && !ITIP.pin) return;
  tipCancel(); if (ITIP.key && !ITIP.pin) hideTip();
  HOV.key = key; HOV.x = e.clientX; HOV.y = e.clientY;
  HOV.t = setTimeout(() => { if (HOV.key === key && !DRAG.on && IPOP.key !== key && tipHovered(key)) { showTip(key, HOV.x, HOV.y); HOV.shown = key; } HOV.t = 0; }, TIP_DELAY);
}, true);
const tipHovered = key => !!document.querySelector('[data-tip="' + CSS.escape(key) + '"]:hover');
/* a thing redrawn away under a still mouse sends no pointerout: its tooltip used to stay over the world until the mouse met another one */
setInterval(() => { if (HOV.shown && ITIP.key === HOV.shown && !ITIP.pin && !tipHovered(HOV.shown)) hideTip(); if (!ITIP.key) HOV.shown = null; }, 250);
document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && HOV.t) { HOV.x = e.clientX; HOV.y = e.clientY; } }, true);
document.addEventListener('pointerout', e => {
  if (e.pointerType !== 'mouse') return; const t = e.target.closest('[data-tip]'); if (!t || t.contains(e.relatedTarget)) return;
  if (HOV.key === t.dataset.tip) tipCancel(); if (!ITIP.pin && ITIP.key === t.dataset.tip) hideTip();
}, true);
{ const pin = showTip; showTip = function (key, x, y, pinned) { pin(key, x, y, pinned); const el = $('#itip'); el.classList.remove('pop-in'); void el.offsetWidth; el.classList.add('pop-in');
    if (pinned) popOpen('itip', () => hideTip()); }; }
{ const base = hideTip; hideTip = function () { base(); popDrop('itip'); }; }
addEventListener('blur', () => { tipCancel(); hideTip(); });

/* ---------- item information popup (click or tap a backpack tile) ---------- */
const IPOP = { key: null, cmp: false, confirm: null, sig: '', html: '', at: null };
const FINE = matchMedia('(hover: hover) and (pointer: fine)');
const DROP_CONFIRM_GOLD = 25;   // an item (or stack) worth this much, or anything exceptional, rare, magical or marked, asks before it drops
function ipopItem(key) { if (!key || !P) return null; const i = key.indexOf(':'), k = key.slice(0, i), v = key.slice(i + 1); return k === 'pack' ? findU(P.pack, v) : k === 'eq' ? P.equip[v] : null; }
/* a paper doll slot (v0.64): what is worn there and every backpack piece that fits, each compared with it, one tap to equip */
const SLOT_POP_MAX = 8;
function slotCandidates(s) { const cur = P.equip[s]; return P.pack.items.filter(it => { const d = SF.ITEMS[it.id]; return d && d.slot === s && it !== cur; })
  .sort((a, b) => (s === 'weapon' ? 0 : EQ.protection(b) - EQ.protection(a)) || SF.itemName(a).localeCompare(SF.itemName(b)) || a.uid - b.uid); }
function slotPopHtml(s) {
  const S = EQ.SLOT[s], cur = P.equip[s], two = s === 'shield' && !cur && EQ.twoHanded(P.equip.weapon);
  let h = `<button class="x ipx" data-a="ipclose" aria-label="Close slot">×</button><div class="ipslot">${esc(S.n)}</div>`;
  if (cur) {   // tall screens show the worn piece in full; short ones a one-line summary that opens on demand, so the swap list stays in view
    const full = IPOP.more || VH >= 600, d = SF.ITEMS[cur.id], key = d.cat === 'shield' ? 'Shield AR ' + f1w(EQ.shieldAR(cur)) : d.slot === 'weapon' ? (() => { const w = SF.weaponOf(cur), r = w && dmgRange(w); return r ? 'Damage ' + r[0] + '–' + r[1] : ''; })() : d.fam && d.cat !== 'jewelry' ? 'Protection ' + f1w(EQ.protection(cur)) : '';
    if (full) { h += itemTip(cur, { compare: false, icon: 44 }); const desc = itemDesc(cur); if (desc) h += `<p class="ipdesc">${esc(desc)}</p>`; }
    else h += `<div class="ipworn">${bagIcon(cur, 36)}<span class="ipcn"><b>${esc(d.fam ? EQ.fullName(cur) : SF.itemName(cur))}</b><span class="note">${esc([key, cur.cond !== undefined && SF.WEARABLE(cur.id) ? 'durability ' + Math.max(0, Math.round(cur.cond)) + '/' + (cur.maxc || 100) : ''].filter(Boolean).join(' · '))}</span></span></div>`;
    h += `<div class="acts ipacts">${ipopActions(cur, 'eq:' + s)}${VH < 600 ? btn('ipmore', full ? 'Less' : 'Stats', {}, full ? 'on' : '') : ''}</div>`; }
  else h += `<p class="note ipempty">${two ? 'Both hands hold your ' + esc(SF.itemName(P.equip.weapon)) + '.' : 'Nothing worn here.'}</p>`;
  const list = slotCandidates(s);
  if (list.length) {
    h += `<div class="ipcands"><div class="ipcl">${cur ? 'Swap with' : 'From your backpack'}</div>`;
    for (const it of list.slice(0, SLOT_POP_MAX)) { const cmp = compareLines(it).replace(/<span class="note">vs [^<]*<\/span>/, '');
      h += `<div class="ipcand">${bagIcon(it, 32)}<span class="ipcn"><b data-tip="pack:${it.uid}">${esc((it.qty > 1 ? it.qty + ' × ' : '') + (SF.ITEMS[it.id].fam || it.quality === 'exceptional' ? EQ.fullName(it) : SF.itemName(it)))}</b>${cmp || '<span class="note">no change</span>'}</span>${btn('equip', 'Equip', { u: it.uid, slot: s }, 'ac')}</div>`; }
    if (list.length > SLOT_POP_MAX) h += `<p class="note">${list.length - SLOT_POP_MAX} more in the backpack.</p>`;
    h += '</div>';
  } else if (!cur) h += `<p class="note">Nothing in your backpack fits here.</p>`;
  return h;
}
function itemWorth(it) { const d = SF.ITEMS[it.id]; if (!d) return 0; if (it.id === 'gold') return it.qty || 1; return d.fam ? EQ.value(it) : (SF.PRICES[it.id] || 0) * (it.qty || 1); }
function isValuable(it, q) {
  const d = SF.ITEMS[it.id]; if (!d) return false; const part = q && it.qty > 1 ? Math.min(1, q / it.qty) : 1;   // dropping part of a stack: that part's worth
  return itemWorth(it) * part >= DROP_CONFIRM_GOLD || it.quality === 'exceptional' || !!d.rare || !!d.spell || it.id === 'spellbook' || !!(it.mark) || !!it.creatorName || !!it.venom;
}
/* short, factual descriptions from the item's own data; nothing for items whose data says nothing */
function itemDesc(it) {
  const d = SF.ITEMS[it.id], c = SF.CONSUMABLES[it.id]; if (!d) return '';
  if (c) return c.heal ? `Restores ${c.heal} hit points.` : c.stam ? `Restores ${c.stam} stamina.` : c.mana ? `Restores ${c.mana} mana.` : c.cure ? 'Cures poison.' : c.blast ? `Bursts for ${c.blast} damage in ${c.radius} m after ${c.fuse} s.` : '';
  if (d.spell && SF.SPELL[d.spell]) return `A scroll of ${SF.SPELL[d.spell].n}.`;
  if (it.id === 'spellbook') return (it.spells || []).length + ' spells inscribed.';
  if (it.id === 'rune') return it.mark ? 'Marked: ' + it.mark.name + '.' : 'Unmarked.';
  if (d.use === 'eat') return 'Food.'; if (d.use === 'bandage') return 'Binds wounds; with Healing it cures and resurrects.';
  return '';
}
/* magical properties from the item itself (venom charges, enchanted spells); none for plain goods */
function itemMagic(it) { const L = []; if (it.venom) L.push('Venom · ' + it.venom.charges + ' charge' + (it.venom.charges === 1 ? '' : 's')); if ((it.magic || it.charm) && it.unid) L.push('Magic, not yet identified'); else L.push(...SF.MAGIC_LOOT.lines(it)); return L; }   // UOR-7: properties, durability, slayer, charges (src/equipment.js)   // an unidentified level is not shown
function ipopActions(it, key) {
  const d = SF.ITEMS[it.id], [k, v] = key.split(':'); let a = '';
  const use = SF.MAGIC_LOOT.charmOf(it) && !it.unid ? btn('mcharm', 'Use (' + it.charm.c + ' charge' + (it.charm.c === 1 ? '' : 's') + ')', { u: it.uid }, 'ac') : '';   // UOR-7: a wand, or a worn charm
  if (k === 'eq') { a += use; if (d.trade || it.id === 'garment') a += btn('uneq', 'Unequip', { s: v }); if (SF.WEARABLE(it.id) && it.cond !== undefined && it.cond < (it.maxc || 100)) a += btn('repair', 'Repair', { u: it.uid }); if (d.trade) a += btn('drop', 'Drop', { u: it.uid }); return a; }
  a = bagActions2(it) + (SF.MAGIC_LOOT.isWand(it) ? use : '');
  if (d.stack && it.qty > 1) a = a.replace(/(<button[^>]*data-a="split"[^>]*>Split half<\/button>)/, '$1' + btn('split', 'Split 1', { u: it.uid, q: 1 }));
  if (d.slot && EQ.SLOT[d.slot]) a += btn('ipcmp', IPOP.cmp ? 'Hide compare' : 'Compare', {}, IPOP.cmp ? 'on' : '');
  return a;
}
function ipopHtml(it, key) {
  const d = SF.ITEMS[it.id];
  let h = `<button class="x ipx" data-a="ipclose" aria-label="Close item information">×</button>` + itemTip(it, { compare: false, icon: 44 });
  const desc = itemDesc(it), mg = itemMagic(it);
  if (mg.length) h += `<div class="ipmag">${mg.map(esc).join('<br>')}</div>`;
  if (desc) h += `<p class="ipdesc">${esc(desc)}</p>`;
  if (IPOP.cmp && d.slot && EQ.SLOT[d.slot]) { const cur = P.equip[d.slot]; h += compareLines(it) || `<div class="cmp"><span class="note">${cur === it ? 'This is what you wear.' : cur ? 'Same as ' + esc(SF.itemName(cur)) + '.' : 'Nothing worn there.'}</span></div>`;
    if (cur && cur !== it) h += `<details class="ipcur"><summary>Worn: ${esc(SF.itemName(cur))}</summary>${itemTip(cur, { compare: false, icon: 28 })}</details>`; }
  if (IPOP.confirm) { const c = IPOP.confirm; h += `<div class="ipconfirm" role="alertdialog"><b>Drop ${esc((it.qty > 1 ? it.qty + ' × ' : '') + SF.itemName(it))}?</b><span class="note">Worth about ${itemWorth(it)} gold. Anyone can pick it up.</span><div class="acts">${btn('drop', 'Drop it', { u: c.u, q: c.q || '', ok: 1 }, 'on')}${btn('ipnodrop', 'Keep', {}, 'ac')}</div></div>`; }
  else h += `<div class="acts ipacts">${ipopActions(it, key)}</div>`;
  return h;
}
function placeIpop() {
  const el = $('#ipop'); if (el.hidden) return; const w = el.offsetWidth, h = el.offsetHeight;
  const k = IPOP.key || '', slot = k.startsWith('eq:') || k.startsWith('slot:') ? k.slice(k.indexOf(':') + 1) : null;
  const cell = k.startsWith('pack:') ? document.querySelector(`#panel .bagcell[data-u="${k.slice(5)}"],#panel .bagitem[data-u="${k.slice(5)}"]`) : slot ? document.querySelector(`#eqwin .eqs[data-s="${slot}"]`) : null;
  const r = cell ? cell.getBoundingClientRect() : IPOP.at; if (cell) IPOP.at = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  let L, T;
  // beside the window that holds the item (the paper doll or the backpack) when there is room, so the doll and the other tiles stay visible and clickable
  const win = cell && cell.closest('#eqwin,#panel') ? cell.closest('#eqwin,#panel').getBoundingClientRect() : null;
  if (win && (win.right + 8 + w <= VW - 6 || win.left - 8 - w >= 6)) { L = win.right + 8 + w <= VW - 6 ? win.right + 8 : win.left - w - 8; T = cl(r.top - 10, 6, Math.max(6, VH - h - 6)); }
  else if (r) { L = r.right + 8; if (L + w > VW - 6) L = r.left - w - 8; if (L < 6) L = cl((r.left + r.right) / 2 - w / 2, 6, Math.max(6, VW - w - 6)); T = cl(r.top, 6, Math.max(6, VH - h - 6)); }
  else { L = (VW - w) / 2; T = (VH - h) / 2; }
  el.style.left = Math.round(L) + 'px'; el.style.top = Math.round(T) + 'px';
}
function openItemPop(key) {
  const it = key && key.startsWith('slot:') ? EQ.SLOT[key.slice(5)] : ipopItem(key); if (!it) return closeItemPop();
  tipCancel(); hideTip(); hideCtx(); popClose('ctxm');
  const fresh = IPOP.key !== key; IPOP.key = key; if (fresh) { IPOP.cmp = false; IPOP.confirm = null; IPOP.at = null; IPOP.more = false; }
  IPOP.sig = ''; refreshItemPop(true); const el = $('#ipop'); if (fresh) { el.classList.remove('pop-in'); void el.offsetWidth; el.classList.add('pop-in'); }
  popOpen('ipop', () => closeItemPop(true));
}
function closeItemPop(fromStack) {
  const el = $('#ipop'); if (!IPOP.key && el.hidden) return; IPOP.key = null; IPOP.cmp = false; IPOP.confirm = null; IPOP.sig = ''; IPOP.html = ''; el.hidden = true; el.innerHTML = '';
  if (!fromStack) popDrop('ipop');
  if (bagUid !== null && PANEL === 'bag') { bagUid = null; renderPanel(); }
  if (EQW.sel) { EQW.sel = null; renderEqWin(true); }
}
/* cheap signature first: the popup is rebuilt only when the item (or what it is compared with) actually changed */
function refreshItemPop(force) {
  if (!IPOP.key) return;
  if (IPOP.key.startsWith('slot:')) {   // the slot view lives while the Character window is open
    const s = IPOP.key.slice(5); if (!P || P.ghost || !EQ.SLOT[s] || $('#eqwin').hidden) return closeItemPop();
    const cur = P.equip[s], sig = ['slot', s, cur && cur.uid, cur && cur.cond, P.pack.ver, P.pack.items.length, P.equip.weapon && P.equip.weapon.uid, Math.round(P.str), IPOP.more, VH < 600].join('|');
    if (!force && sig === IPOP.sig) return; IPOP.sig = sig; const el = $('#ipop'), html = slotPopHtml(s); if (html !== IPOP.html) { el.innerHTML = html; IPOP.html = html; } el.hidden = false; el.classList.toggle('touch', !FINE.matches); el.classList.add('slotpop'); placeIpop(); return;
  }
  const it = ipopItem(IPOP.key);
  if (!it || !P || P.ghost || (IPOP.key.startsWith('pack:') && PANEL !== 'bag')) return closeItemPop();
  const d = SF.ITEMS[it.id], cur = d.slot ? P.equip[d.slot] : null;
  const sig = [it.uid, it.qty, it.cond, it.uses, it.quality, cur && cur.uid, cur && cur.cond, IPOP.cmp, IPOP.confirm && IPOP.confirm.u, Math.round(P.str), Math.round(P.stam / 10)].join('|');
  if (!force && sig === IPOP.sig) return; IPOP.sig = sig;
  const el = $('#ipop'), html = ipopHtml(it, IPOP.key); if (html !== IPOP.html) { el.innerHTML = html; IPOP.html = html; } el.hidden = false; el.classList.toggle('touch', !FINE.matches); el.classList.remove('slotpop'); placeIpop();
}
/* every way an item can be dropped (popup, context menu, paper doll) asks first when it is valuable */
{ const baseDrop = ACT.drop; ACT.drop = (d, b) => {
    const it = findU(P.pack, d.u) || Object.values(P.equip).find(x => x && x.uid === +d.u);
    if (it && !d.ok && isValuable(it, +d.q || 0)) { hideCtx(); popClose('ctxm'); const key = findU(P.pack, d.u) ? 'pack:' + it.uid : 'eq:' + Object.keys(P.equip).find(s => P.equip[s] === it);
      if (IPOP.key !== key) openItemPop(key); IPOP.confirm = { u: it.uid, q: d.q }; refreshItemPop(true); return; }
    IPOP.confirm = null; baseDrop(d, b); refreshItemPop(true); }; }
Object.assign(ACT, {
  baginspect: d => { const key = 'pack:' + d.u; if (IPOP.key === key) { closeItemPop(); return; } bagUid = +d.u; renderPanel(); openItemPop(key); },
  ipclose: () => { closeItemPop(); snd('ui.close'); },
  ipcmp: () => { IPOP.cmp = !IPOP.cmp; refreshItemPop(true); },
  ipnodrop: () => { IPOP.confirm = null; refreshItemPop(true); },
  ipmore: () => { IPOP.more = !IPOP.more; refreshItemPop(true); } });
{ const base = openCtx; openCtx = function (src, x, y) { closeItemPop(); base(src, x, y); if (!$('#ctxm').hidden) popOpen('ctxm', () => hideCtx()); }; }
{ const base = hideCtx; hideCtx = function () { base(); popDrop('ctxm'); }; }
{ const base = closePanel; closePanel = function () { base(); if (IPOP.key) closeItemPop(); }; }
{ const base = renderPanel; renderPanel = function (top) { base(top); if (IPOP.key) refreshItemPop(); }; }
{ const base = refreshHud; refreshHud = function () { base(); if (IPOP.key) refreshItemPop(); }; }   // a hotbar draught changes the open stack too
addEventListener('resize', () => { if (IPOP.key) placeIpop(); });
/* ---------- the target frame: hidden until you pick something, compact, cleared when it no longer makes sense ---------- */
/* retention distances in world tiles (1 tile = 1 m). These only decide how long the frame keeps a target; attack, spell and
   interaction ranges are separate rules and are not read or changed here. */
const TARGET_RETAIN = { creature: 12, object: 5, slack: 1, grace: .75, jump: 6 };
const TGT = { ref: null, lim: 0, far: 0, lv: 0, px: 0, py: 0, more: false, h: '', reason: '' };
const isCreature = t => t && (t.kind === 'mon' || t.kind === 'npc' || t.kind === 'ally' || t.kind === 'pet' || t.kind === 'player');
const tgtDist = t => t.kind === 'node' ? Math.hypot(t.x + .5 - P.x, t.y + .5 - P.y) : dist(t, P);
const combatTarget = () => { const t = P && P.armed ? P.armT || P.sel : null; return t && (t.kind === 'mon' || t.kind === 'npc') ? t : null; };   // the one the swing is armed on (P.armT), not whoever is merely chosen
function interactTarget() { const s = P && P.sel; if (!s || s === P) return null; const d = tgtDist(s); return (s.kind === 'npc' && d <= 2.5 && los(P, s)) || (s.kind === 'corpse' && d <= 2) || (s.kind === 'node' && d <= 2.2) ? s : null; }
/* why a target stops being valid: gone from the world, dead without a corpse hand-over, hidden, a node whose ground changed */
function tgtInvalid(t) {
  if (t === P) return P.ghost ? 'ghost' : '';
  if (t.gone) return 'gone';
  if (t.kind === 'node') { if (t.skill === 'fishing') return tAt(t.x, t.y) === T.WA ? '' : 'gone'; return NODE[tAt(t.x, t.y)] === t.skill ? '' : 'depleted'; }
  if (!ents.includes(t)) return 'gone';
  if (t.kind === 'mon' && (t.dead || t.hp <= 0)) return 'dead';
  if (t.hidden) return 'hidden';
  return '';
}
/* clearing the selection always ends the armed attack on it: the swing only ever hits the selected creature, so a
   cleared frame never keeps attacking something you can no longer see (same as the × button since v0.18c) */
function tgtClear(reason) {
  if (!P || !P.sel) return; if (P.armed) { P.calmOn = P.sel; P.armed = false; }   // and no war-mode auto-defend re-arms on it (v0.56)
  P.sel = null; TGT.ref = null; TGT.more = false; TGT.reason = reason || 'manual';
  const el = $('#tgt'); el.hidden = true; el._h = ''; TGT.h = '';
}
function tgtTrack() {
  const t = P.sel; if (!t) { TGT.ref = null; return false; }
  const lv = levelAt(Math.floor(P.x), Math.floor(P.y));
  if (t !== TGT.ref) { TGT.ref = t; TGT.more = false; TGT.far = 0; TGT.lv = lv; TGT.px = P.x; TGT.py = P.y; TGT.reason = '';
    const R = isCreature(t) ? TARGET_RETAIN.creature : TARGET_RETAIN.object; TGT.lim = t === P ? Infinity : Math.max(R, tgtDist(t)) + TARGET_RETAIN.slack; return true; }
  const why = tgtInvalid(t); if (why) { tgtClear(why); return false; }
  const jumped = Math.hypot(P.x - TGT.px, P.y - TGT.py) > TARGET_RETAIN.jump; TGT.px = P.x; TGT.py = P.y;
  if (t !== P && (lv !== TGT.lv || jumped)) { tgtClear(lv !== TGT.lv ? 'area' : 'travel'); return false; }
  if (t === P || (DEV.on && DEV.open)) return true;   // the developer panel's inspector follows its actor anywhere
  const R = isCreature(t) ? TARGET_RETAIN.creature : TARGET_RETAIN.object, d = tgtDist(t);
  TGT.lim = Math.max(R + TARGET_RETAIN.slack, Math.min(TGT.lim, d + TARGET_RETAIN.slack));   // picked from afar: the limit closes in as you approach, never below R + slack
  if (d > TGT.lim) { if (!TGT.far) TGT.far = GT; else if (GT - TGT.far >= TARGET_RETAIN.grace) { tgtClear('distance'); return false; } }
  else TGT.far = 0;                                                     // back inside: the grace timer resets (no flicker at the edge)
  return true;
}
const ROLE_N = { banker: 'Banker', campbank: 'Camp banker', smith: 'Smith', qsmith: 'Quay smith', trainer: 'Trainer', workshop: 'Workshop', apothecary: 'Apothecary', provisioner: 'Provisioner', guard: 'Guard', healer: 'Healer', assay: 'Assayer', quaywarden: 'Quaywarden', traveller: 'Traveller', trader: 'Travelling merchant', boat: 'Boatman', ferry: 'Ferryman', outlaw: 'Outlaw' };
function npcLabel(t) { const nm = String(t.name || ''), i = nm.indexOf(', '); const prof = t.life && t.life.prof; const role = i > 0 ? nm.slice(i + 2) : ROLE_N[t.role] || ROLE_N[prof] || (t.role ? cap1(String(t.role)) : prof ? cap1(String(prof)) : 'Townsperson'); return [i > 0 ? nm.slice(0, i) : nm, cap1(role)]; }
function npcAction(t) { if (t.role === 'banker' || t.role === 'campbank') return 'Bank'; if (SHOPS[t.role]) return 'Trade'; return 'Talk'; }
const hpBar = (f, col) => `<div class="bar sm tf-hp"><i style="width:${Math.round(cl(f, 0, 1) * 100)}%;background:${col || (f > .5 ? '#5fd068' : f > .25 ? '#f0c040' : '#f04848')}"></i></div>`;
function tfModel(t) {
  const m = { dot: 'neu', name: '', sub: [], bar: '', chips: [], acts: '', more: '' }; const dm = Math.round(tgtDist(t)) + ' m';
  if (t === P) { m.dot = 'self'; m.name = P.name; m.sub.push('You'); m.bar = hpBar(P.hp / SF.maxHp(P)); const inv = typeof owInParty === 'function' && ONW && ONW.pinv && ONW.pinv.until > GT; m.acts = (inv ? btn('popen', 'Party', {}, 'ac') : '') + btn('useitem', 'Bandage', { id: 'bandage' }) + (!inv && typeof owInParty === 'function' && owInParty() ? btn('popen', 'Party', {}) : '') + (typeof owGuild === 'function' && ONW && ONW.guildOn ? btn('gopen', 'Guild', {}) : ''); m.more = btn('abil', 'Anatomy', { id: 'anatomy' }); }   // MP-08b: your party (an invitation waiting comes first: a phone shows only the first button); MP-08c: your guild
  else if (t.kind === 'player') { const n = t.noto || 'innocent'; m.dot = n === 'murderer' ? 'red' : n === 'criminal' ? 'grey' : 'blue'; m.name = t.name; m.sub.push(cap1(n)); m.sub.push(dm); m.bar = t.ghost ? '' : hpBar(t.hp / t.max); }
  else if (t.kind === 'remote') { m.dot = 'blue'; m.name = t.name; m.sub.push(t.ghost ? 'Ghost' : t.title || 'Player'); m.sub.push(dm);   // another player online (src/online.js); MP-06-02: Trade
    m.acts = (t.ghost ? '' : btn('tropen', 'Trade', {}, 'ac')) + btn('bandother', t.ghost ? 'Resurrect' : 'Bandage', {});
    if (typeof owIgnoring === 'function' && t.characterId) { const ig = owIgnoring(t.characterId); if (ig) m.chips.push(['Ignored', '']); m.more = btn('ignore', ig ? 'Hear again' : 'Ignore', { id: t.characterId, op: ig ? 'remove' : 'add' }) + btn('hpreport', 'Report', { id: t.characterId }); }   // MP-08a; MP-08d: report to a Game Master
    if (typeof ONW !== 'undefined' && ONW && ONW.guildOn && t.characterId) { const st = owGuildStanding(t); if (st) m.chips.push([st === 'enemy' ? 'Enemy' : st === 'ally' ? 'Ally' : 'Guild', st === 'enemy' ? 'warn' : '']); if (t.ga) m.sub.push('[' + t.ga + ']'); if (!t.g && (owGuildRank() === 'master' || owGuildRank() === 'officer')) m.more += btn('ginvite', 'Invite to guild', {}); }   // MP-08c
    if (typeof ONW !== 'undefined' && ONW && ONW.partyOn && t.characterId) { if (owPartyMember(t.characterId)) { m.chips.push(['Party', '']); if (owPartyLeads()) m.more += btn('premove', 'Remove from party', { id: t.characterId }); } else if (!owInParty() || owPartyLeads()) m.more += btn('pinvite', 'Invite to party', {}); }   // MP-08b
    if (!t.ghost && typeof ONW !== 'undefined' && ONW && ONW.theft) m.more += btn('abil', 'Snoop', { id: 'snoop' }) + btn('abil', 'Steal', { id: 'steal' }); }   // MP-05-08b
  else if (t.kind === 'ally') { m.dot = 'blue'; m.name = t.name; m.sub.push(t.ghost ? 'Ghost' : 'Ally · ' + (t.order === 'follow' ? 'following' : 'holding')); m.sub.push(dm); if (t.poison) m.chips.push(['Poisoned', 'warn']); if (!t.ghost) m.bar = hpBar(t.hp / t.max);
    m.acts = btn('bandother', t.ghost ? 'Resurrect' : t.poison ? 'Cure' : 'Bandage', {}, 'ac') + (t.ghost ? '' : btn('allycmd', t.order === 'follow' ? 'Hold' : 'Follow', { c: t.order === 'follow' ? 'wait' : 'follow' })); m.more = t.ghost ? '' : btn('abil', 'Anatomy', { id: 'anatomy' }); }
  else if (t.kind === 'pet') { m.dot = 'blue'; m.name = t.name; m.sub.push('Pet · ' + (t.order || 'follow')); if (t.type && !t.summon) m.sub.push(loyaltyWord(t)); m.sub.push(dm); m.bar = hpBar(t.hp / t.max, '#5fd068');
    if (t.foreign || (t.summon && t.summon.wild)) { m.sub[0] = t.summon ? 'Summoned' : 'Pet'; if (t.type) m.more = btn('abil', 'Lore', { id: 'lore' }); }   // someone else's, or a wild one: it takes no orders, and its Dismiss used to release your own pet
    else { m.acts = (t.type && !t.summon && !P.mount && SF.SK.rideable(t.type) ? btn('ride', 'Ride', {}, 'ac') : '') + (isPackBeast(t) && !t.summon ? btn('beastopen', 'Pack', {}, 'ac') : '') + btn('petcmd', 'Follow', { c: 'follow' }) + btn('petcmd', 'Stay', { c: 'stay' });   // Ride and Pack first: a phone shows only the first one outside the more button
      m.more = (t.type ? btn('abil', 'Treat', { id: 'vet' }) + btn('abil', 'Feed', { id: 'feed' }) + btn('abil', 'Lore', { id: 'lore' }) : '') + btn('petcmd', petSureOf(t) ? 'Sure?' : 'Dismiss', { c: 'dismiss' }); } }
  else if (t.kind === 'mon') { const d = MON[t.type] || {}, pr = ecoP(t.type), hostile = ecoEnemy(t, P) || t.target === P;
    m.dot = d.boss ? 'boss' : hostile ? 'red' : 'grey'; m.name = t.name; m.sub.push(d.boss ? 'Boss' : hostile ? 'Hostile' : pr.temper === 'timid' ? 'Timid' : 'Wild');
    const st = { idle: '', chase: t.target === P ? 'after you' : 'hunting', tele: 'winding up!', strike: 'striking', rec: 'recovering', return: 'leashing back', flee: 'fleeing' }[t.state]; if (st) m.sub.push(st); m.sub.push(dm);
    m.bar = hpBar(t.hp / t.max);
    if (combatTarget() === t) m.chips.push(['⚔ Attacking', 'atk']); if (t.poison) m.chips.push(['Poisoned', 'warn']); if (t.rooted > GT) m.chips.push(['Rooted', '']); if (t.pacified > GT) m.chips.push(['Lulled', '']); if (t.ward > 0) m.chips.push(['Ward', '']);
    if (ents.some(e => e.kind === 'pet' && !e.gone)) m.acts += btn('petcmd', 'Pets attack', { c: 'attack' }, 'on');
    if (tameMin(t.type) !== null && !d.boss && !t.ownedBy) { const o = sv('animaltaming') >= 10 || questObjective(), b = btn('abil', 'Tame', { id: 'tame' }); if (o === true || (o && /^Tame/.test(o.t))) m.acts += b; else m.more += b; }   // a tamer, or an errand that asks for it: in plain sight, not behind ⋯ ("press Tame", said Rolf, and no such button was on the screen).   // every kind with a taming minimum (SK.TAME_MIN), as tameStart; never someone's pet (online)
    if (tameMin(t.type) !== null || isAnimal(t)) m.more += btn('abil', 'Lore', { id: 'lore' }); if ((isAnimal(t) || tameMin(t.type) !== null) && !t.ownedBy && (SF.count(P.pack, 'crook') || (P.equip.weapon && P.equip.weapon.id === 'crook'))) m.more += btn('abil', 'Herd', { id: 'herd' });   // MP-05-07b: Animal Lore, Herding (game.js tfPanel)
    if (SF.count(P.pack, 'lute')) m.more += (d.boss ? '' : btn('abil', 'Lullaby', { id: 'peace' }) + btn('abil', 'Entice', { id: 'entice' }) + btn('abil', 'Provoke', { id: 'provoke' })) + btn('abil', 'Discord', { id: 'discordance' });   // SBX-15: the old Lullaby and Discord ids had no ability behind them; Discord is Discordance now (a boss too)
    if (HUMANOID[t.type] && !t.ownedBy && t.target !== P) m.more += btn('abil', 'Snoop', { id: 'snoop' }) + btn('abil', 'Steal', { id: 'steal' }); else if (d.purse && t.target !== P) m.more += btn('abil', 'Pickpocket', { id: 'pick' }); m.more += btn('abil', 'Anatomy', { id: 'anatomy' }); }   // MP-05-08b: Snoop / Steal on a humanoid's pack (game.js packOwner)
  else if (t.kind === 'npc') { const [nm, role] = npcLabel(t), q = questObjective(), no = notoOf(t); m.dot = no ? NOTO_DOT[no] : 'blue'; m.name = nm; m.sub.push(role); m.sub.push(dm); if (no === 'criminal') m.chips.push(['Criminal', 'warn']); else if (no === 'murderer' && t.role !== 'outlaw') m.chips.push(['Murderer', 'warn']); if (combatTarget() === t) m.chips.push(['⚔ Attacking', 'atk']); if (q && q.at === t) m.chips.push(['! Quest', 'quest']); if (t.adv) { m.sub.splice(1, 0, advStatus(t)); if (t.ghost) m.chips.push(['Ghost', 'warn']); } if (t.downed) m.chips.push([t.road ? 'Wounded' : 'Knocked down', 'warn']); else if ((t.npcFight || t.road) && !t.ghost && t.hp < t.max) m.bar = hpBar(t.hp / t.max); if (t.foe && alive(t.foe)) m.chips.push(['⚔ Fighting', 'atk']);
    m.acts = `<button class="btn sm ac" data-a="tact">${npcAction(t)}</button>`; if (tgtDist(t) <= 2.5 && !los(P, t)) { m.chips.push(['Out of sight', 'warn']); m.acts = m.acts.replace(' ac"', '"'); } if (t.road && t.hp < t.max && !P.ghost) m.acts = btn('bandother', 'Bandage', {}, 'ac') + (t.downed ? '' : m.acts.replace(' ac"', '"')); }   // a hurt passer-by (server/src/world/rescue.ts)
  else if (t.kind === 'corpse') { m.dot = 'item'; m.name = t.name; const ls = t.cont && Number.isFinite(t.cont.diedAt) ? SF.lootStatus(t.cont, P.id, GT) : null;   /* loot rights exist only on bodies that carry them (player bodies today) */ if (t.cont) m.sub.push(t.cont.items.length ? t.cont.items.length + ' stack' + (t.cont.items.length === 1 ? '' : 's') : 'empty'); m.sub.push(dm);
    if (ls && (t.mine || !ls.lawful)) m.chips.push([cap1(ls.label), ls.lawful ? '' : 'warn']);
    m.acts = `${drillBody(t) ? '' : '<button class="btn sm ac" data-a="tact">Loot</button>'}${t.mon && !t.skinned ? '<button class="btn sm" data-a="skin">Skin</button>' : ''}`; }
  else if (t.kind === 'node') { const fish = t.skill === 'fishing', rw = t.skill === 'mining' || t.skill === 'lumberjacking', tier = fish ? 0 : nodeTier(t.x, t.y), need = t.skill === 'forage' ? 0 : SF.NODE_TIER_MIN[tier];   // forage is no skill (src/rules.js): a selected reagent patch broke the card and every HUD refresh after it
    m.dot = 'res'; m.name = cap1(rw ? nodeLabel(t) : t.name); if (t.skill === 'mining' && m.name === 'Rock face') m.name = 'Mining deposit';
    m.sub.push(t.skill === 'forage' ? 'Forage' : SF.SKILL[t.skill].n + (need ? ' ' + need : '')); if (!fish) m.sub.push(rw ? nodeNote(t) : nodeStock(t.x, t.y).n + ' left'); if (!fish && isQuayNode(t.x, t.y)) m.sub.push('training'); m.sub.push(dm);
    if (need && sv(t.skill) < need) m.chips.push([`Needs ${SF.SKILL[t.skill].n} ${need}`, 'warn']);
    m.acts = `<button class="btn sm ac" data-a="tact">${t.skill === 'mining' ? 'Mine' : t.skill === 'lumberjacking' ? 'Chop' : fish ? 'Fish' : 'Gather'}</button>` + (rw ? `<button class="btn sm" data-a="survey">${t.skill === 'mining' ? 'Survey' : 'Read grain'}</button>` : ''); }
  return m;
}
/* phones: one bar, the name and the one main action; the rest stays behind ⋯ (someone you can talk to has nothing behind it) */
function tfSlim(t, m) {
  const [main = '', ...rest] = m.acts.match(/<button[\s\S]*?<\/button>/g) || [], more = rest.join('') + (t.kind === 'npc' ? '' : m.more);
  const fight = t.kind === 'mon' || (t === P ? P.hp < SF.maxHp(P) : t.max > 0 && t.hp < t.max);
  return `<div class="tf-h"><i class="tf-dot ${m.dot}" aria-hidden="true"></i><b class="tf-n">${esc(m.name)}</b>${main}${more ? `<button class="tf-more${TGT.more ? ' on' : ''}" data-a="tfmore" aria-expanded="${TGT.more}" aria-label="More actions">⋯</button>` : ''}<button class="x tf-x" data-a="desel" aria-label="Clear target">×</button></div>`
    + (fight ? m.bar : '') + (TGT.more && more ? `<div class="acts tf-acts">${more}</div>` : '');
}
renderTarget = function () {
  const el = $('#tgt');
  if (!P || P.ghost || !P.sel || !tgtTrack()) { if (!el.hidden) { el.hidden = true; el._h = ''; TGT.h = ''; } return; }
  const m = tfModel(P.sel);
  const moreBtn = m.more ? `<button class="tf-more${TGT.more ? ' on' : ''}" data-a="tfmore" aria-expanded="${TGT.more}" aria-label="More actions" title="More actions">⋯</button>` : '';
  const slim = phoneUI(); el.classList.toggle('slim', slim);
  let h = slim ? tfSlim(P.sel, m) : `<div class="tf-h"><i class="tf-dot ${m.dot}" aria-hidden="true"></i><b class="tf-n">${esc(m.name)}</b>${moreBtn}<button class="x tf-x" data-a="desel" aria-label="Clear target" title="Clear target (Esc)">×</button></div>`;
  if (!slim) {
    h += `<div class="tf-sub">${m.sub.map(esc).join(' · ')}</div>` + m.bar;
    if (m.chips.length) h += `<div class="tf-chips">${m.chips.map(([c, k]) => `<span class="tf-chip ${k}">${esc(c)}</span>`).join('')}</div>`;
    if (m.acts || TGT.more) h += `<div class="acts tf-acts">${m.acts}${TGT.more ? m.more : ''}</div>`;
  }
  if (h === TGT.h && !el.hidden) return;
  if (TGT.press && !el.hidden && TGT.press.sel === P.sel && performance.now() - TGT.press.t < 1500) return;   // a button under a finger stays put: every metre the creature moved rebuilt the card, and a press that fell across it was lost
  const appear = el.hidden; TGT.h = h; el.innerHTML = h; el._h = h; el.hidden = false; if (appear) { el.classList.remove('pop-in'); void el.offsetWidth; el.classList.add('pop-in'); }
};
addEventListener('pointerdown', e => { TGT.press = P && e.target.closest && e.target.closest('#tgt [data-a]') ? { sel: P.sel, t: performance.now() } : null; }, true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { if (TGT.press) setTimeout(() => { TGT.press = null; }, 0); }, true);   // the click comes right after the release
Object.assign(ACT, { desel: () => tgtClear('manual'), tfmore: () => { TGT.more = !TGT.more; } });
/* Escape with nothing open: a spell being prepared or held goes first (alone), then aim, task and armed attack, then the target */
function escapeWorld() {
  if ((P.prep || P.held) && !P.ghost) { cancelCast(); return 'spell'; }   // v0.60 precasting: Esc lets the spell go and nothing else; the armed attack keeps swinging
  if (AIM || P.prep || P.held || P.task || P.batch || P.armed || P.meditating) { ACT.cancel(); return 'cancel'; }
  if (P.sel) { tgtClear('escape'); return 'target'; }
  ACT.cancel(); return 'none';
}

/* test hook additions (see tests/ui-smoke) */
if (window.__SF) Object.assign(window.__SF, { escTargeting, UIPOP, IPOP, TGT, TARGET_RETAIN, openItemPop, closeItemPop, refreshItemPop, tgtClear, tgtTrack, combatTarget, interactTarget, isValuable, escapeWorld, renderTarget: () => renderTarget(), closePanel: () => closePanel(), refreshHud: () => refreshHud(), get bagUid() { return bagUid; } });   // the wrapped versions
