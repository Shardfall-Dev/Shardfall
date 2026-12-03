/* ---------- Game Master item inspector (GM equipment programme, Stage 5) ----------
   A tab in the GM menu (src/gm.js) that shows everything about any worn or backpack item: id and uid, material and studs,
   quality, durability, weight, the effective armour or damage it gives this character, strength, value, where it came from
   and who made it, and which bag icon, paper doll tile and world sprite it resolves to (its own art, another item's art
   standing in for it, or nothing). It also equips a full suit, takes everything off, and cycles the material and quality
   of the chosen item. Read-only on the rules: it calls the same EQ / SF functions the game uses and never changes them.
   GM rights stay out of the save (src/gm.js); what the GM changes on an item is ordinary item state and saves as usual. */

/* ---- which items there are: every worn slot, then the backpack (and one level into bags inside it) ---- */
function gmiItems() {
  const out = [];
  for (const s of SF.EQ.SLOT_IDS || SF.EQ.SLOTS.map(x => x.id)) { const it = P.equip && P.equip[s]; if (it) out.push({ where: 'worn', slot: s, it }); }
  for (const it of P.pack.items) {
    out.push({ where: 'pack', it });
    if (Array.isArray(it.items)) for (const x of it.items) out.push({ where: 'bag', bag: it, it: x });
  }
  return out;
}
const gmiFind = uid => gmiItems().find(x => x.it.uid === uid) || null;
const gmiGear = it => { const d = SF.ITEMS[it.id]; return !!d && !d.stack && (SF.EQ.isGear(it.id) || SF.WEARABLE(it.id)); };
const gmiName = it => typeof gmItemName === 'function' ? gmItemName(it) : SF.ITEMS[it.id] && SF.ITEMS[it.id].fam ? SF.EQ.fullName(it) : SF.itemName(it);
const gmiMatsFor = it => { const d = SF.ITEMS[it.id]; return d && !d.fixedMat && d.prim ? gmMats(d.prim) : []; };
const GMI_QUAL = ['low', 'normal', 'exceptional'];

/* ---- art resolution: what the game will draw for this item, and whether that art is its own ---- */
// bag icon (src/game.js bagIcon, wrapped by src/equipment-ui.js): its own painted tile, else its stand-in's tile, else (gear only)
// its piece of the new equipment art, else the slot silhouette or category glyph.
function gmiBagArt(it) {
  const d = SF.ITEMS[it.id] || {}, R = (typeof BAG_ICONS !== 'undefined' && BAG_ICONS.rect) || {};
  if (R[it.id]) return { kind: 'own', text: 'own painted icon' };
  if (d.icon && R[d.icon]) return { kind: 'alias', text: 'borrows the ' + gmiItemLabel(d.icon) + ' icon' };
  if (d.fam && typeof gearIconUrl === 'function' && gearIconUrl(it)) return { kind: 'own', text: 'its piece of the equipment art' };
  if (d.fam) return { kind: 'missing', text: 'no icon: slot silhouette in the material colour' };
  return { kind: 'missing', text: 'no icon: category glyph' };
}
const gmiItemLabel = id => SF.ITEMS[id] ? SF.ITEMS[id].n || id : id;
// world sprite: the 3D player sheets (src/game.js h3*, src/npc3d.js n3*Job). Armour slots draw the piece sheet of the item's set;
// helmets, gorgets, belts and shields their own model or a shared one; weapons their own model, a stand-in's, or the family's.
const GMI_SET = id => /^plate/.test(id) ? 'plate' : /^chain/.test(id) ? 'chain' : /^ringmail/.test(id) ? 'chain' : /^(leather|studded|bone)/.test(id) ? 'leather' : /^dragon/.test(id) ? 'dragon' : null;
function gmiWorldArt(it) {
  const d = SF.ITEMS[it.id] || {}, slot = d.slot; if (!slot) return { kind: 'none', text: 'not wearable' };
  if (typeof HERO3D === 'undefined') return { kind: 'missing', text: '3D sheets are not in this build' };
  const body = P.look && P.look.body === 'female' && HERO3D.have.female ? 'female' : 'male', have = HERO3D.have[body] || {};
  const sheet = job => have[job] ? job : null, own = (job, model) => ({ kind: model === it.id ? 'own' : 'alias', job, text: (model === it.id ? 'own model' : 'drawn with the ' + gmiItemLabel(model) + ' model') + ' (' + job + ')' });
  const map = (tbl, pre) => { const m = HERO3D[tbl] && HERO3D[tbl][it.id]; if (!m) return null; const job = pre + m; return sheet(job) ? own(job, m) : { kind: 'missing', job, text: 'mapped to ' + job + ', but no ' + body + ' sheet' }; };
  if (slot === 'weapon') {
    const W = HERO3D.weapons, wid = d.wpn || it.id; let m = W[wid], how = 'own model';
    if (!m) { const s = W[SF.WEAPON_ICON_STANDIN && SF.WEAPON_ICON_STANDIN[wid]], fam = SF.WEAPONS[wid] && SF.WEAPONS[wid].fam; if (s && (!fam || s[1] === fam)) { m = s; how = 'stand-in'; } else if (fam && typeof H3_FAMILY_LOOK !== 'undefined' && W[H3_FAMILY_LOOK[fam]]) { m = W[H3_FAMILY_LOOK[fam]]; how = fam + ' family'; } }
    if (!m) return { kind: 'missing', text: 'no weapon model' };
    const job = 'weapon_' + m[0]; if (!sheet(job)) return { kind: 'missing', job, text: 'mapped to ' + job + ', but no ' + body + ' sheet' };
    return how === 'own model' ? { kind: 'own', job, text: 'own model (' + job + ')' } : { kind: 'alias', job, text: 'drawn with the ' + m[0].replace(/_/g, ' ') + ' model, ' + how + ' (' + job + ')' };
  }
  if (slot === 'head') return map('helmets', 'helm_') || { kind: 'missing', text: 'no helmet model: the head is drawn bare' };
  if (slot === 'neck') return map('necks', 'neck_') || { kind: 'missing', text: 'no gorget model: the chest piece covers the neck' };
  if (slot === 'belt') return map('belts', 'belt_') || { kind: 'missing', text: 'no belt model' };
  if (slot === 'shield') return map('shields', 'shield_') || { kind: 'missing', text: 'no shield model' };
  if (slot === 'feet') { const f = map('boots', 'feet_'); if (f) return f; }   // v0.132: boots and shoes are overlay sheets (gear pieces)
  if (slot === 'hands') { const f = map('gloves', 'hands_'); if (f) return f; }   // v0.132: cloth gloves
  if (['chest', 'arms', 'hands', 'legs', 'feet'].includes(slot)) {
    const set = GMI_SET(it.id); if (!set) return { kind: 'missing', text: 'no piece sheet: drawn as the clothes under it' };
    const job = 'piece_' + set + '_' + (slot === 'feet' ? 'feet' : slot), mine = it.id.split('_')[0] === set;
    if (!sheet(job)) return { kind: 'missing', job, text: 'mapped to ' + job + ', but no ' + body + ' sheet' };
    return { kind: mine ? 'own' : 'alias', job, text: (mine ? set + ' piece' : 'drawn as ' + set) + (slot === 'feet' ? ', follows the leggings' : '') + ' (' + job + ')' };
  }
  if (slot === 'robe') return sheet('outfit_robe') ? { kind: 'own', job: 'outfit_robe', text: 'robe outfit in its cloth colour (outfit_robe)' } : { kind: 'missing', text: 'no robe sheet' };
  if (slot === 'cloak') return sheet('outfit_cloak') ? { kind: 'alias', job: 'outfit_cloak', text: 'hooded-cloak outfit over leather or cloth only (outfit_cloak)' } : { kind: 'missing', text: 'no cloak sheet' };
  if (slot === 'tunic') return it.id === 'tabard' && sheet('outfit_tabard') ? { kind: 'own', job: 'outfit_tabard', text: 'tabard outfit over chainmail (outfit_tabard)' } : { kind: 'alias', text: 'drawn as work clothes' };
  if (slot === 'shirt' || slot === 'trousers') return { kind: 'alias', text: 'clothes on the body sheet, in the ' + (slot === 'shirt' ? 'shirt' : 'trousers') + ' colour' };
  if (['ring', 'bracelet', 'necklace'].includes(slot)) return { kind: 'none', text: 'not drawn (jewellery is too small at 128 px)' };
  return { kind: 'missing', text: 'no world art' };
}
// paper doll: the slot tile is the bag icon; the figure shows the piece when the equipment art draws it
function gmiDollArt(it) {
  const d = SF.ITEMS[it.id] || {}; if (!d.slot) return { kind: 'none', text: 'not wearable' };
  const b = gmiBagArt(it); let fig = '';
  try { const pc = SF.GEAR && SF.GEAR.piece ? SF.GEAR.piece(d.slot, it, P.look) : null; fig = pc && pc.art ? '; figure: equipment art piece ' + pc.art : '; figure: not drawn on the doll'; } catch (e) { fig = ''; }
  return { kind: b.kind, text: 'slot tile: ' + b.text + fig };
}

/* ---- the numbers, from the game's own rules ---- */
function gmiRows(f) {
  const it = f.it, d = SF.ITEMS[it.id] || {}, EQ = SF.EQ, rows = [], f1 = v => (Math.round(v * 10) / 10).toFixed(1);
  const sk = k => P.skills && P.skills[k] ? P.skills[k].v / 10 : 0;
  rows.push(['Item id', it.id + (it.uid != null ? ' · uid ' + it.uid : '')]);
  rows.push(['Where', f.where === 'worn' ? 'worn: ' + EQ.SLOT[f.slot].n : f.where === 'bag' ? 'in ' + SF.itemName(f.bag) + ' in the backpack' : 'backpack']);
  rows.push(['Category', (d.cat || 'item') + (d.slot ? ' · slot ' + EQ.SLOT[d.slot].n : '') + (d.fam && EQ.FAMILIES[d.fam] ? ' · ' + EQ.FAMILIES[d.fam].n : '')]);
  const m = d.fixedMat || SF.matOf(it);
  rows.push(['Material', m ? EQ.matLabel(m) + (d.fixedMat ? ' (fixed)' : it.material ? '' : ' (default)') : 'none']);
  if (d.sec || it.sec) rows.push(['Studs', EQ.matLabel(it.sec || 'iron')]);
  rows.push(['Quality', (EQ.QUALITY[it.quality] || EQ.QUALITY.normal).n + (it.quality ? '' : ' (not set)')]);
  rows.push(['Durability', it.cond !== undefined ? `${Math.round(it.cond)} / ${it.maxc}${it.omax !== undefined && it.omax !== it.maxc ? ' (new ' + it.omax + ')' : ''}${EQ.broken(it) ? ' · broken' : ''}` : 'does not wear']);
  rows.push(['Weight', f1(SF.itemWt(it)) + ' (' + SF.itemKg(it).toFixed(2) + ' kg)' + (it.kgMul && it.kgMul !== 1 ? ' (material ×' + it.kgMul + ')' : '') + (it.qty > 1 ? ' · ' + it.qty + ' in the stack' : '')]);
  if (d.cat === 'shield') rows.push(['Shield AR', f1(EQ.shieldAR(it))]);
  else if (d.fam && d.slot && d.cat !== 'jewelry') {
    const reg = EQ.SLOT[d.slot].regions;
    rows.push(['Armour', `${f1(EQ.regionAR(it))} on ${reg.length ? reg.join(', ') : 'no body region'} · ${f1(EQ.protection(it))} of the total AR (base ${f1(EQ.baseProtection(it))})`]);
  }
  const w = SF.weaponOf(it);
  if (w) {
    const bonus = (SF.SK && SF.SK.magicDmg ? SF.SK.magicDmg(it) : 0) + (SF.METAL_DMG[SF.matOf(it)] || 0);
    const at = roll => SF.rawDamage({ roll, bonus, quality: it.quality, cond: it.cond, maxc: it.maxc, tactics: sk('tactics'), anatomy: sk('anatomy'), str: P.str }).value;
    const pure = roll => Math.max(0, roll + (SF.QUALITY_DMG[it.quality] || 0) + bonus);
    rows.push(['Damage', `base ${w.dmg[0]}–${w.dmg[1]} · item ${pure(w.dmg[0])}–${pure(w.dmg[1])} · you ${f1(at(w.dmg[0]))}–${f1(at(w.dmg[1]))} before armour`]);
    rows.push(['Weapon', `${SF.SKILL[w.skill] ? SF.SKILL[w.skill].n : w.skill} · ${w.two ? 'two-handed' : 'one-handed'} · ${w.int.toFixed(1)} s${w.proc && SF.PROC && SF.PROC.DEFS[w.proc] ? ' · automatic: ' + SF.PROC.DEFS[w.proc].n : ''}`]);
  }
  const need = EQ.strReq(it); if (need) rows.push(['Strength', need + (P.str < need ? ' (you have ' + P.str + ')' : '')]);
  if (it.magic) rows.push(['Magic', `${it.magic.k} level ${it.magic.l}`]);
  rows.push(['Value', EQ.value(it) + ' gold']);
  rows.push(['Owner', `${P.name}${f.where === 'worn' ? ' (worn)' : ' (carried)'} · origin ${it.origin || 'unknown'}${it.creatorName ? ' · made by ' + it.creatorName : ''}${it.maker ? ' · maker\'s mark ' + it.maker : ''}`]);
  return rows;
}

/* ---- actions ---- */
// re-make the item's material and quality the way the spawn and crafting code makes them, keeping uid, crafter, magic and the worn fraction
function gmiReforge(it, mat, quality) {
  const d = SF.ITEMS[it.id], EQ = SF.EQ, frac = it.cond !== undefined && it.maxc ? it.cond / it.maxc : 1;
  let f;
  if (d.fam) f = EQ.fields(it.id, { material: mat, sec: it.sec, quality, origin: it.origin, creatorId: it.creatorId, creatorName: it.creatorName });
  else if (EQ.looseFields) f = EQ.looseFields(it.id, { material: mat, quality, origin: it.origin });
  else { f = { quality }; if (mat) f.material = mat; if (it.maxc !== undefined) { f.maxc = it.maxc; f.omax = it.omax; } }
  for (const k of ['material', 'kgMul']) if (!(k in f)) delete it[k];
  Object.assign(it, f);
  if (it.maxc !== undefined) it.cond = Math.max(frac > 0 ? 1 : 0, Math.round(it.maxc * frac));
  return it;
}
function gmiAfter() { P.pack.ver = (P.pack.ver || 0) + 1; if (SF.EQ.refresh) SF.EQ.refresh(P); if (typeof eqChanged === 'function') eqChanged(); save(); }
function gmiCycle(uid, what, dir) {
  const f = gmiFind(uid); if (!f || !gmiGear(f.it)) return gmSay('Pick an item that has a material or quality.', true);
  const it = f.it, d = SF.ITEMS[it.id];
  if (what === 'mat') {
    const ms = gmiMatsFor(it); if (!ms.length) return gmSay(gmiName(it) + (d.fixedMat ? ' is always ' + SF.EQ.matLabel(d.fixedMat).toLowerCase() + '.' : ' has no material to change.'), true);
    const cur = Math.max(0, ms.indexOf(SF.matOf(it))); gmiReforge(it, ms[(cur + dir + ms.length) % ms.length], it.quality || 'normal');
  } else {
    if (!SF.ITEMS[it.id].fam && SF.QUALITY_CATS && !SF.QUALITY_CATS[d.cat]) return gmSay(gmiName(it) + ' has no quality.', true);
    const cur = Math.max(0, GMI_QUAL.indexOf(it.quality || 'normal')); gmiReforge(it, it.material || (d.fixedMat ? undefined : SF.matOf(it)) || undefined, GMI_QUAL[(cur + dir + 3) % 3]);
  }
  gmiAfter(); gmSay('Now ' + gmiName(it) + '.');
}
// a full suit: one piece per slot of the family, with a helmet where the family has none (src/gm.js gmSuitIds when it exists)
const GMI_SUIT_HELM = { studded: 'leather_cap', ringmail: 'open_helm', plate: 'plate_helm', chain: 'chain_coif', leather: 'leather_cap' };
function gmiSuitIds(fam) {
  if (typeof gmSuitIds === 'function') return gmSuitIds(fam);
  if (!SF.EQ.FAMILIES[fam] || ['helm', 'shield', 'jewelry'].includes(fam)) return null;
  const ids = SF.EQ.DEFS.filter(d => d.fam === fam).map(d => d.id); if (GMI_SUIT_HELM[fam] && SF.ITEMS[GMI_SUIT_HELM[fam]]) ids.push(GMI_SUIT_HELM[fam]);
  const seen = {}; return ids.filter(id => { const sl = SF.ITEMS[id].slot; if (!sl || seen[sl]) return false; seen[sl] = 1; return true; });
}
const gmiSuitFams = () => Object.keys(SF.EQ.FAMILIES).filter(k => { const s = gmiSuitIds(k); return s && s.length > 1; });
function gmiEquipSuit(fam) {
  const ids = gmiSuitIds(fam); if (!ids) return;
  const mats = id => gmMats(SF.ITEMS[id].prim), refused = [];
  let worn = 0;
  for (const id of ids) {
    const d = SF.ITEMS[id], mat = GM.mat && !d.fixedMat && mats(id).includes(GM.mat) ? GM.mat : undefined;
    const it = SF.EQ.make(id, { material: mat, quality: GM.quality, origin: 'gm' }); P.pack.items.push(it);
    const r = SF.EQ.equipItem(P, { uid: it.uid, slot: d.slot }); if (r.ok) worn++; else refused.push(SF.itemName(it) + ': ' + r.reason);
  }
  gmiAfter(); GM.insUid = P.equip.chest ? P.equip.chest.uid : GM.insUid;
  gmSay(`Wearing a full ${SF.EQ.FAMILIES[fam].n.toLowerCase()} suit: ${worn} of ${ids.length} pieces on${refused.length ? '; ' + refused.join('; ') + ' (left in the backpack)' : ''}. What it replaced is in the backpack.`, false);
}
function gmiRemoveAll() {
  let n = 0; for (const s of Object.keys(P.equip || {})) if (P.equip[s] && SF.EQ.unequipItem(P, { slot: s }).ok) n++;
  gmiAfter(); gmSay(n ? `Took off ${n} item${n > 1 ? 's' : ''}; they are in the backpack.` : 'Nothing is worn.');
}
function gmiToggleWear(uid) {
  const f = gmiFind(uid); if (!f) return;
  const r = f.where === 'worn' ? SF.EQ.unequipItem(P, { slot: f.slot }) : f.where === 'pack' ? SF.EQ.equipItem(P, { uid, slot: SF.ITEMS[f.it.id].slot }) : { ok: false, reason: 'take it out of the bag first' };
  if (!r.ok) return gmSay(r.reason, true); gmiAfter(); gmSay((f.where === 'worn' ? 'Took off ' : 'Now wearing ') + gmiName(f.it) + '.');
}

/* ---- the tab ---- */
const GMI_KIND = { own: ['own', 'gmiok'], alias: ['stand-in', 'gmial'], missing: ['missing', 'gmimiss'], none: ['—', 'gmina'] };
function gmInspectHtml() {
  const all = gmiItems(), worn = all.filter(x => x.where === 'worn'), pack = all.filter(x => x.where !== 'worn');
  if (GM.insUid == null || !gmiFind(GM.insUid)) GM.insUid = (worn[0] || pack.find(x => gmiGear(x.it)) || pack[0] || { it: {} }).it.uid;
  const ico = it => typeof bagIcon === 'function' ? bagIcon(it, 28) : '';
  const row = x => `<button type="button" class="gmb gmirow${x.it.uid === GM.insUid ? ' on' : ''}" data-gm="ins" data-v="${x.it.uid}" aria-pressed="${x.it.uid === GM.insUid}">${ico(x.it)}<span>${gmEsc(gmiName(x.it))}${x.it.qty > 1 ? ' ×' + x.it.qty : ''}</span><small>${gmEsc(x.where === 'worn' ? SF.EQ.SLOT[x.slot].n : x.where === 'bag' ? 'in ' + SF.itemName(x.bag) : '')}</small></button>`;
  const f = gmiFind(GM.insUid);
  let det = '<p class="gmnote">Nothing to inspect: you carry nothing.</p>';
  if (f) {
    const it = f.it, gear = gmiGear(it), arts = [['Bag icon', gmiBagArt(it)], ['Paper doll', gmiDollArt(it)], ['World sprite', gmiWorldArt(it)]];
    const tag = k => { const g = GMI_KIND[k.kind] || GMI_KIND.none; return `<b class="gmitag ${g[1]}">${g[0]}</b>`; };
    const canMat = gear && gmiMatsFor(it).length > 0, canQ = gear && (SF.ITEMS[it.id].fam || !SF.QUALITY_CATS || SF.QUALITY_CATS[SF.ITEMS[it.id].cat]);
    det = `<div class="gmihd">${typeof bagIcon === 'function' ? bagIcon(it, 56) : ''}<b id="gmi-name">${gmEsc(gmiName(it))}</b></div>
      <div class="gmrow">${canMat ? `<span>Material</span><button type="button" class="gmb" data-gm="inscyc" data-k="mat" data-v="-1" aria-label="Previous material">◀</button><button type="button" class="gmb" data-gm="inscyc" data-k="mat" data-v="1" aria-label="Next material">▶</button>` : ''}
        ${canQ ? `<span>Quality</span><button type="button" class="gmb" data-gm="inscyc" data-k="q" data-v="-1" aria-label="Lower quality">◀</button><button type="button" class="gmb" data-gm="inscyc" data-k="q" data-v="1" aria-label="Higher quality">▶</button>` : ''}
        ${SF.ITEMS[it.id] && SF.ITEMS[it.id].slot && f.where !== 'bag' ? `<button type="button" class="gmb" data-gm="inswear" data-v="${it.uid}">${f.where === 'worn' ? 'Take off' : 'Wear'}</button>` : ''}</div>
      <table class="gmitab" id="gmi-rows">${gmiRows(f).map(([k, v]) => `<tr><th scope="row">${gmEsc(k)}</th><td>${gmEsc(v)}</td></tr>`).join('')}
      ${arts.map(([k, a]) => `<tr data-art="${k === 'Bag icon' ? 'bag' : k === 'Paper doll' ? 'doll' : 'world'}" data-kind="${a.kind}"><th scope="row">${k}</th><td>${tag(a)} ${gmEsc(a.text)}</td></tr>`).join('')}</table>
      ${typeof H3 !== 'undefined' && H3.off ? '<p class="gmnote">3D sprites are off in this page (opened from disk or ?hero3d=0): the world sprite above is what a served build draws.</p>' : ''}
`;
  }
  const fams = gmiSuitFams();
  return `<div class="gmrow"><span>Full suit</span><select data-gmi="insfam" aria-label="Armour family">${fams.map(k => `<option value="${k}"${GM.insFam === k ? ' selected' : ''}>${gmEsc(SF.EQ.FAMILIES[k].n)}</option>`).join('')}</select>
      <button type="button" class="gmb pri" data-gm="inssuit">Equip full suit</button><button type="button" class="gmb warn" data-gm="insoff">Remove all</button></div>
    <p class="gmnote">The suit uses the Material and Quality chosen in Spawn (${gmEsc(GM.mat ? gmMatName(GM.mat) : 'default')}, ${gmEsc(SF.EQ.QUALITY[GM.quality].n.toLowerCase())}); a material that does not fit a piece is left at its default. Nothing here changes the rules: the numbers are the game's own.</p>
    <div class="gmins"><div class="gmilist" role="group" aria-label="Items"><div class="gmh">Worn <small class="gmnote">${worn.length}</small></div>${worn.map(row).join('') || '<p class="gmnote">Nothing worn.</p>'}
      <div class="gmh">Backpack <small class="gmnote">${pack.length}</small></div>${pack.map(row).join('') || '<p class="gmnote">Empty.</p>'}</div>
      <div class="gmidet" id="gmidet" aria-live="polite">${det}</div></div>`;
}
function gmInspectClick(a, t) {
  const v = t.dataset.v;
  if (a === 'ins') { GM.insUid = +v; return true; }
  if (a === 'inscyc') { gmiCycle(GM.insUid, t.dataset.k, +v); return true; }
  if (a === 'inswear') { gmiToggleWear(+v); return true; }
  if (a === 'inssuit') { gmiEquipSuit(GM.insFam || gmiSuitFams()[0]); return true; }
  if (a === 'insoff') { gmiRemoveAll(); return true; }
  return false;
}
document.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.gmi === 'insfam') GM.insFam = t.value; });   // its own listener, so src/gm.js gmChange stays as it is
(function gmiStyle() {
  const s = document.createElement('style'); s.id = 'gmicss';
  s.textContent = `.gmins{display:grid;grid-template-columns:minmax(200px,1fr) 2fr;gap:10px;align-items:start}
.gmilist{display:flex;flex-direction:column;gap:3px;max-height:440px;overflow:auto}.gmilist .gmh{margin:6px 0 3px}
.gmirow{display:flex;align-items:center;gap:6px;text-align:left;padding:3px 6px;min-height:36px}.gmirow span{flex:1}.gmirow small{color:#b8a27a;font-size:11px}
.gmidet{background:#2a1e10;border:1px solid #6a4e24;border-radius:8px;padding:8px 10px;box-shadow:inset 0 1px 6px #0008}
.gmihd{display:flex;align-items:center;gap:10px;margin-bottom:6px}.gmihd b{font:bold 15px Georgia,serif;color:#ffd88a}
.gmitab{width:100%;border-collapse:collapse;font-size:12.5px}.gmitab th{text-align:left;color:#d8b878;font-weight:normal;padding:3px 8px 3px 0;vertical-align:top;white-space:nowrap}
.gmitab td{padding:3px 0;border-bottom:1px dotted #3a2c18;word-break:break-word}
.gmitag{display:inline-block;font-size:10.5px;padding:0 5px;border-radius:4px;margin-right:4px}.gmiok{background:#3c5a26;color:#d8f0b8}.gmial{background:#6a5018;color:#ffe0a0}.gmimiss{background:#6a2418;color:#ffc8b8}.gmina{background:#3a3024;color:#b8a27a}
@media (max-width:600px){.gmins{grid-template-columns:1fr}.gmilist{max-height:220px}}`;
  document.head.appendChild(s);
})();
if (typeof window !== 'undefined' && window.__GM) Object.assign(window.__GM, { items: gmiItems, rows: uid => { const f = gmiFind(uid); return f ? gmiRows(f) : null; }, art: uid => { const f = gmiFind(uid); return f ? { bag: gmiBagArt(f.it), doll: gmiDollArt(f.it), world: gmiWorldArt(f.it) } : null; }, suitIds: window.__GM.suitIds || gmiSuitIds, reforge: gmiReforge });   // test hook (tests/gm-smoke); not a security boundary
