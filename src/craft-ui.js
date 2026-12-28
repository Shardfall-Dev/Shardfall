/* ================= CRAFTING WINDOW (CRAFT-14a, Crafting Master Plan V2.0 §21) =================
   Presentation only: no odds, prices or outcomes are invented here. Every number comes from the shared rules the server also
   runs (SF.craftPlan, SF.craftOutputs, SF.toolUses / SF.toolMaxUses, EQ.protection, SF.itemDamage, SF.fedFor), so the
   preview is the same offline and online. Making still goes through the game's own `cmake` action (offline startCraft, online
   the server's craft op), unchanged.
   What it adds to the station window:
   - one window, two panes on a wide screen (recipe list left, the chosen recipe right); one pane on a phone (list → detail → Back)
   - search across the whole catalogue (every recipe of every station, Inscription included), not just this station's list
   - filters: All · Ready (can be made here and now) · ★ (favourites, from every station)
   - favourites and the last recipe made per station, kept in the interface settings (SETTINGS, this device), never in the save
   - the outcome side by side, Normal and Exceptional: name, maker's mark, weight, protection or damage, durability, tool uses,
     well-fed time; the tool you will use with its material, quality and uses left of its maximum
   Design: docs/design/CRAFTING_UI_SPEC.md. Test: tests/craft-ui-smoke/run.py. */
const CW = { q: '', filter: 'all', wide: false, listKey: '', ls: 0, ds: 0, dKey: '' };
const cwFavs = () => Array.isArray(SETTINGS.craftFav) ? SETTINGS.craftFav : (SETTINGS.craftFav = []);
const cwIsFav = id => cwFavs().includes(id);
const cwLast = st => (SETTINGS.craftLast && SETTINGS.craftLast[st]) || null;
const CW_STN = { forge: 'forge', anvil: 'anvil', bench: 'workbench', still: 'alchemy still', fire: 'cooking fire', spin: 'spinning wheel', loom: 'loom', any: '' };   // spin, loom: CRAFT-06 (src/textiles.js)
const cwStnName = r => r.station === 'any' ? SF.SKILL[r.skill].n : CW_STN[r.station] || r.station;
/* a recipe made at this window's station (the forge window also shows the anvil's, as before) */
const cwHere = r => FAMILY[CUI.st].includes(r.station) && (!FAMILY_SKILL[CUI.st] || r.skill === FAMILY_SKILL[CUI.st]);
/* wide: room for both panes at the current interface size (a phone, landscape or upright, keeps one pane) */
/* the room between the player frame and the minimap / action buttons, in screen pixels: a window there hides none of the HUD */
function cwRoom() {
  const me = $('#me') && $('#me').getBoundingClientRect(), tr = $('#topr') && $('#topr').getBoundingClientRect(), act = $('#act'), x = me && me.width ? Math.round(me.right + 6) : SAFE.l + 4;
  let lim = VW - SAFE.r - 4; if (tr && tr.width) lim = Math.min(lim, tr.left - 6);
  if (act) for (const b of act.querySelectorAll('button')) { const q = b.getBoundingClientRect(); if (q.width && q.height && q.left > x) lim = Math.min(lim, q.left - 6); }
  return { x, lim };
}
function cwIsWide() { const k = typeof uiScale === 'function' ? uiScale() : 1, rm = cwRoom(); return VH >= 540 && (rm.lim - rm.x) / k >= 700; }
/* search: every word must appear in the recipe's name, its product, skill, station, category or family */
function cwHay(r) {
  if (r._cwh) return r._cwh; const d = SF.ITEMS[r.out] || {};
  return (r._cwh = [recipeName(r), d.n, SF.SKILL[r.skill] && SF.SKILL[r.skill].n, cwStnName(r), recipeCat(r), r.sub, r.fixedMat && SF.matName(r.fixedMat), r.prim && 'any ' + r.prim].filter(Boolean).join(' ').toLowerCase());
}
function cwSearch(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return [];
  const hits = SF.RECIPES.filter(r => SF.ITEMS[r.out] && words.every(w => cwHay(r).includes(w)));
  const name = r => recipeName(r).toLowerCase();   // this station's first, then names that start with the search, then by skill minimum
  return hits.sort((a, b) => (cwHere(b) - cwHere(a)) || (name(b).startsWith(words[0]) - name(a).startsWith(words[0])) || (a.min - b.min) || name(a).localeCompare(name(b)));
}
function cwRow(r) {
  const [st, cls] = rowStatus(r), q = r.qty > 1 ? ` ×${r.qty}` : '', here = cwHere(r), on = CUI.rid === r.id;
  const sub = `${SF.SKILL[r.skill].n} ${r.min}${matNote(r)}${here ? '' : ' · ' + (r.station === 'any' ? 'anywhere' : 'at the ' + cwStnName(r))}`;
  return `<button class="crow ${cls}${on ? ' sel' : ''}" data-a="crec" data-r="${r.id}"${on ? ' aria-current="true"' : ''}>${rowIcon({ id: r.out, material: matFor(r) || undefined })}<span class="nm">${cwIsFav(r.id) ? '<i class="cwstar" aria-label="favourite">★</i> ' : ''}${esc(recipeName(r))}${q}<br><span class="note">${esc(sub)}</span></span><span class="v">${esc(here ? st : rowStatus(r)[1] === 'na' ? st : 'elsewhere')}</span><span class="chev">›</span></button>`;
}
function cwList() {
  const list = craftList(); let h = '', rows, key;
  const cats = [...new Set(list.map(recipeCat))]; if (!CUI.cat || !cats.includes(CUI.cat)) CUI.cat = cwFirstCat(cats);
  const seg = (f, label, title) => `<button class="btn sm ${CW.filter === f ? 'ac' : ''}" data-a="cwf" data-f="${f}" aria-pressed="${CW.filter === f}" title="${title}">${label}</button>`;
  h += `<div class="cwbar"><span class="seg" role="group" aria-label="Show">${seg('all', 'All', 'Every recipe')}${seg('ready', 'Ready', 'What you can make here now')}${seg('fav', '★', 'Favourites')}</span><input id="craftq" type="search" placeholder="Search all recipes" value="${esc(CW.q)}" autocomplete="off" spellcheck="false" aria-label="Search every crafting recipe"></div>`;
  const last = cwLast(CUI.st), lr = last && SF.RECIPE[last];
  if (CW.q.trim()) {
    const all = cwSearch(CW.q.trim()); rows = CW.filter === 'fav' ? all.filter(r => cwIsFav(r.id)) : CW.filter === 'ready' ? all.filter(r => cwHere(r) && rowStatus(r)[1] === 'ok') : all; key = 'q:' + CW.q + CW.filter;
    h += `<p class="note cwcount">${rows.length ? rows.length + ' recipe' + (rows.length === 1 ? '' : 's') + ' in the whole catalogue' : 'No recipe matches “' + esc(CW.q.trim()) + '”.'}</p>`;
    if (rows.length > 60) { h += rows.slice(0, 60).map(cwRow).join('') + `<p class="note">${rows.length - 60} more: add a word to narrow the search.</p>`; return [h, key]; }
  } else if (CW.filter === 'fav') {
    rows = cwFavs().map(id => SF.RECIPE[id]).filter(r => r && SF.ITEMS[r.out]).sort((a, b) => (cwHere(b) - cwHere(a)) || recipeName(a).localeCompare(recipeName(b))); key = 'fav';
    if (!rows.length) h += '<p class="note cwcount">No favourites yet. Choose a recipe and press ☆ to keep it here, from any station.</p>';
  } else {
    h += `<div class="tabs">${cats.map(c => btn('ccat', c, { c }, c === CUI.cat ? 'ac' : '')).join('')}</div>`;
    rows = list.filter(r => recipeCat(r) === CUI.cat);
    if (CUI.cat === 'Armor') { const subs = EQ.ARMOR_SUBS.filter(s => rows.some(r => r.sub === s)); if (!subs.includes(CRAFT_SUB[CUI.st])) CRAFT_SUB[CUI.st] = subs[0];
      h += `<div class="tabs subtabs">${subs.map(s => btn('csub', s, { s }, s === CRAFT_SUB[CUI.st] ? 'ac' : '')).join('')}</div>`; rows = rows.filter(r => r.sub === CRAFT_SUB[CUI.st]).sort((a, b) => a.min - b.min); }
    if (CW.filter === 'ready') { rows = list.filter(r => rowStatus(r)[1] === 'ok'); if (!rows.length) h += '<p class="note cwcount">Nothing you can make here right now: the list under All says what each recipe needs.</p>'; }
    key = 'c:' + CUI.cat + ':' + (CRAFT_SUB[CUI.st] || '') + CW.filter;
  }
  if (lr && !CW.q.trim() && CW.filter === 'all') h += `<button class="btn sm cwlast" data-a="crec" data-r="${lr.id}" title="The last recipe you made here">↻ Last made: ${esc(recipeName(lr))}</button>`;
  return [h + rows.map(cwRow).join(''), key + ':' + CUI.st];
}
/* the outcome of one success, Normal beside Exceptional, from SF.craftOutputs (the same call the attempt itself makes) */
function cwOutcome(r, p) {
  const mark = !!P.cx.mark, o = SF.craftOutputs(P, p, false, { mark }, true)[0], ox = p.quality ? SF.craftOutputs(P, p, true, { mark }, true)[0] : null, d = SF.ITEMS[r.out];
  const cols = ox ? [o, ox] : [o], rows = [];
  const add = (label, f, cls) => { const v = cols.map(f); if (v.every(x => x === null || x === undefined || x === '')) return; rows.push([label, v, cls]); };
  add('You make', it => `${it.qty > 1 ? it.qty + ' × ' : ''}${SF.itemName(it)}`);
  if (ox && SF.QPROFILE[p.qp] && SF.QPROFILE[p.qp].mark) add('Maker’s mark', it => it.maker ? `“by ${it.maker}”` : it === ox ? (p.sk < 100 ? 'at skill 100' : mark ? '' : 'off') : '—');
  add('Resulting weight', it => f1w(SF.itemWt(it)));
  if (d.fam && d.cat !== 'jewelry') add(d.cat === 'shield' ? 'Shield AR' : 'Expected protection', it => f1w(d.cat === 'shield' ? EQ.shieldAR(it) : EQ.protection(it)));
  if (SF.weaponOf(o)) add('Damage', it => { const dm = SF.itemDamage(it); return dm ? f1w(dm.range[0]) + '–' + f1w(dm.range[1]) : null; });
  add('Durability', it => it.omax || null);
  if (SF.WORK_TOOLS && SF.WORK_TOOLS[r.out] && !d.stack) add('Uses', it => it.maxu || SF.toolMaxUses(it));
  if (d.cat === 'food' && typeof SF.fedFor === 'function') add('Well fed', it => Math.round(SF.fedFor(it) / 60) + ' min');
  if (d.str) add('Required Strength', () => d.str);
  let h = `<div class="cwout${ox ? '' : ' one'}" role="table" aria-label="What one success makes"><span role="columnheader"></span><span role="columnheader">Normal</span>${ox ? `<span role="columnheader" class="ex">Exceptional<small>${p.sk < p.effMin ? '—' : pctText(p.perExc) + ' per attempt'}</small></span>` : ''}`;
  for (const [label, v] of rows) h += `<span role="rowheader">${label}</span>` + v.map((x, i) => `<span class="${i ? 'ex' : ''}${i && x !== v[0] ? ' up' : ''}"${label === 'You make' && i === 0 ? ` data-tip="craft:${r.id}|${p.mat || ''}|${p.sec || ''}"` : ''}>${esc(x === null || x === undefined ? '—' : String(x))}</span>`).join('');
  h += '</div>';
  if (!ox) h += `<p class="note">${SF.QPROFILE[p.qp] && SF.QPROFILE[p.qp].cap === 0 ? 'This product has no Exceptional grade.' : 'No Exceptional result at your skill yet.'}</p>`;
  return h;
}
function cwTool(r, tool) {
  if (!r.tool) return '';
  const it = tool.it, T = SF.ITEMS[r.tool];
  if (!it) return `<div class="row"><span class="nm">Tool</span><span class="v ${tool.ok ? '' : 'warn'}">${esc(tool.t)}</span></div>`;
  const left = SF.toolUses(it), max = SF.toolMaxUses(it), what = [it.material && SF.matName(it.material), it.quality === 'exceptional' ? 'exceptional' : null, it.maker ? 'by ' + it.maker : null].filter(Boolean).join(', ');
  return `<div class="row">${rowIcon({ id: r.tool })}<span class="nm">Tool: ${esc(T.n)}${what ? ` <span class="note">(${esc(what)})</span>` : ''}</span><span class="v ${left <= 5 ? 'warn' : ''}">${left} / ${max} uses · 1 per attempt</span></div>`;
}
function cwDetail(r) {
  const stn = craftStation(r), tool = toolState(r, stn.st), mats = recMats(r), secs = EQ.recipeSecs(r);
  CUI.mat = matFor(r) || CUI.mat; CUI.sec = secFor(r) || CUI.sec;
  const p = SF.craftPlan(P, P.pack, r, mats ? matFor(r) : null, secs ? secFor(r) : null), pct = pctText;
  const why = p.reason || (!stn.st ? stn.why : !tool.ok ? tool.t : ''), can = !why, fav = cwIsFav(r.id);
  let h = `<div class="tabs cwhd">${CW.wide ? '' : btn('cback', '‹ Back')}<b class="dt">${esc(recipeName(r))}${r.qty > 1 ? ' ×' + r.qty : ''}</b><span class="note" style="margin-left:auto">${p.sk < p.effMin ? 'too hard' : pct(p.chance) + ' success' + (p.quality ? ' · ' + pct(p.perExc) + ' exceptional' : '')}</span><button class="btn sm cwfav${fav ? ' ac' : ''}" data-a="cwfav" data-r="${r.id}" aria-pressed="${fav}" title="${fav ? 'Remove from favourites' : 'Add to favourites'}" aria-label="Favourite">${fav ? '★' : '☆'}</button></div>`;
  if (!cwHere(r)) h += `<p class="note cwwhere">Made ${r.station === 'any' ? 'anywhere, with ' + esc(SF.SKILL[r.skill].n) : 'at the ' + esc(cwStnName(r))}${stn.st ? '' : ': ' + esc(stn.why)}</p>`;
  if (mats) h += matButtons(r, mats, matFor(r), 'cmat', r.prim === 'hide' ? 'Leather' : r.prim === 'wood' ? 'Wood' : 'Metal');
  if (secs) h += matButtons(r, secs, secFor(r), 'csec', 'Stud metal (rivets)');
  h += `<div class="mk">${can ? '' : `<p class="warn" style="margin:2px 0">${esc(cap1(why))}</p>`}<div class="row">${btn('cmake', 'Make 1', { n: 1 }, can ? 'ac' : '')}${btn('cmake', 'Make 5', { n: 5 })}<span class="step">${btn('cn', '−', { d: -1 })}<b>${CUI.n}</b>${btn('cn', '+', { d: 1 })}</span>${btn('cmake', 'Make ' + CUI.n, { n: CUI.n })}</div></div>`;
  h += '<div class="sec">One success makes</div>' + cwOutcome(r, p);
  if (p.quality && p.sk >= 100 && SF.QPROFILE[p.qp].mark) h += `<div class="row"><span class="nm">Maker's mark on exceptional pieces</span>${btn('cmark', P.cx.mark ? 'On' : 'Off', {}, P.cx.mark ? 'ac' : '')}</div>`;
  h += '<div class="sec">Inputs per attempt</div>';
  for (const l of p.lines) { const nm = (l.mat ? SF.matName(l.mat) + ' ' : '') + SF.ITEMS[l.id].n.toLowerCase(); h += `<div class="row">${rowIcon({ id: l.id })}<span class="nm">${l.qty} × ${esc(nm)}</span><span class="v ${l.have < l.qty ? 'warn' : ''}">have ${l.have}${l.have < l.qty ? ' · need ' + (l.qty - l.have) : ''}</span></div>`; }
  h += cwTool(r, tool);
  h += `<div class="row"><span class="nm">Station</span><span class="v ${stn.st ? '' : 'warn'}">${stn.st ? (r.station === 'any' ? 'none needed ✓' : r.station === 'anvil' ? 'anvil, forge alongside ✓' : cwStnName(r) + ' ✓') : esc(stn.why)}</span></div>`;
  const gateTxt = p.gate > r.min ? ` · ${EQ.matLabel(p.mat)} needs ${p.gate}` : '';
  h += `<div class="sec">Odds</div><div class="kv"><span>Skill</span><span class="${p.sk < p.effMin ? 'warn' : ''}">${SF.SKILL[r.skill].n} ${p.sk.toFixed(1)} · minimum ${r.min}${gateTxt}</span><span>Difficulty</span><span>${p.diff}</span><span>Success</span><span>${p.sk < p.effMin ? '—' : pct(p.chance)}</span>`;
  if (p.quality) h += `<span>Exceptional</span><span>${p.sk < p.effMin ? '—' : pct(p.perExc) + ' per attempt (' + pct(p.exc) + ' of successes)'}</span>`;
  h += `<span>On failure</span><span>lose ${p.lines.map(l => l.fail + ' ' + SF.ITEMS[l.id].n.toLowerCase()).join(', ')}${r.tool && tool.it ? ', 1 tool use' : ''}</span><span>Time</span><span>${SF.craftTime(r)} s each</span></div>`;
  h += '<p class="note">A batch stops if you move, take damage, cancel or run short. Up to 20 attempts.</p>';
  return h;
}
function cwPanel() {
  if (!CUI) return null; const el = $('#panel'); CW.wide = cwIsWide(); el.classList.toggle('cwide', CW.wide);
  const title = (CUI.home && typeof FN_HOME_N !== 'undefined' && FN_HOME_N[CUI.st]) || STATION_N[CUI.st];
  const r = CUI.rid && SF.RECIPE[CUI.rid]; if (CUI.rid && !r) CUI.rid = null;
  const foot = '<p class="note">Failed attempts lose a quarter of each input, rounded up. Skill minimums are hard limits.</p>';
  if (!CW.wide) { if (r) return [title, cwDetail(r)]; const [l, key] = cwList(); CW.listKey = key; return [title, l + foot]; }
  const [l, key] = cwList(); CW.listKey = key;
  const d = r ? cwDetail(r) : `<p class="note cwpick">Choose a recipe on the left to see what it needs, the odds and what it makes. Search looks through every recipe, not only this station's.</p>`;
  return [title, `<div class="cw2"><div class="cwl" role="region" aria-label="Recipes">${l}${foot}</div><div class="cwd" role="region" aria-label="Recipe">${d}</div></div>`];
}
craftDetail = r => ['Crafting', cwDetail(r)]; PANELS.craft = cwPanel;
/* the two panes keep their own scroll through re-renders (health ticks, a made item): the list unless its contents changed, the
   detail unless another recipe was chosen */
{ const base = renderPanel; renderPanel = function (top) {
    const el = $('#panel'), l0 = el && el.querySelector('.cwl'), d0 = el && el.querySelector('.cwd'), k0 = CW.listKey, r0 = CW.dKey;
    const ls = l0 ? l0.scrollTop : 0, ds = d0 ? d0.scrollTop : 0; base(top);
    if (PANEL !== 'craft') return; CW.dKey = CUI && CUI.rid || '';
    const l1 = el.querySelector('.cwl'), d1 = el.querySelector('.cwd');
    if (l1 && l0 && CW.listKey === k0) l1.scrollTop = ls;
    if (d1 && d0 && CW.dKey === r0 && !top) d1.scrollTop = ds;
    if (l1 && CW.dKey && CW.dKey !== r0) { const s = l1.querySelector('.crow.sel'); if (s) { const a = s.getBoundingClientRect(), b = l1.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) try { s.scrollIntoView({ block: 'nearest' }); } catch (_) { } } }
  }; }
/* a wide window keeps one height, so choosing another recipe never makes it jump */
{ const base = placePanel; placePanel = function (fresh) {
    const el = $('#panel');
    if (el && !el.hidden) el.style.height = el.dataset.kind === 'craft' && el.classList.contains('cwide') ? (el.style.maxHeight || '') : '';
    base(fresh); if (!el || el.hidden || el.dataset.kind !== 'craft') return;
    if (el.classList.contains('cwide')) el.style.height = el.style.maxHeight;
    /* the crafting window never covers the player frame, the minimap or the action buttons where there is room beside them
       (a Steam Deck at Handheld size gets the one-pane window here, cwIsWide) */
    if (VH < 520 || winSaved('craft')) return;   // a window the player moved stays where they put it; a landscape phone: ui-shell's own phone placement already keeps the HUD clear
    const r = el.getBoundingClientRect(), rm = cwRoom();
    const pf = $('#me') && $('#me').getBoundingClientRect();   // upright phone: a tall window, centred, must not reach up over the player frame
    const grow = matchMedia('(pointer:coarse)').matches && !$('#chips').textContent ? 20 : 0;   // on a phone the empty status line takes no room, so leave it some
    if (pf && pf.width && r.width > rm.lim - rm.x && r.left < pf.right && r.top < pf.bottom + grow + 4) { const t = Math.round(pf.bottom + grow + 6), room = VH - SAFE.b - 4 - t; if (r.height <= room) el.style.top = t + 'px'; else { el.style.top = t + 'px'; el.style.maxHeight = Math.max(180, room / uiScale()) + 'px'; } return; }
    if (r.width <= rm.lim - rm.x && (r.left < rm.x || r.right > rm.lim)) el.style.left = Math.round(Math.max(rm.x, Math.min(r.left, rm.lim - r.width))) + 'px';
  }; }
PANEL_MAXH.craft = 620;
document.addEventListener('input', e => { if (e.target && e.target.id === 'craftq' && PANEL === 'craft') { CW.q = e.target.value; renderPanel(); } });
/* Make: remember the recipe as this station's last (both offline and online, before the online handler takes the click) */
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#panel [data-a="cmake"]'); if (!b || PANEL !== 'craft' || !CUI || !CUI.rid) return;
  SETTINGS.craftLast = Object.assign({}, SETTINGS.craftLast, { [CUI.st]: CUI.rid }); saveSettings(); }, true);
Object.assign(ACT, {
  cwf: d => { CW.filter = d.f === 'ready' || d.f === 'fav' ? d.f : 'all'; renderPanel(); snd('ui.page'); },
  cwfav: d => { const f = cwFavs(), i = f.indexOf(d.r); if (i >= 0) f.splice(i, 1); else if (SF.RECIPE[d.r]) f.push(d.r); saveSettings(); renderPanel(); snd('ui.page'); },
  ccat: d => { CUI.cat = d.c; CW.filter = 'all'; renderPanel(true); snd('ui.page'); },
  crec: d => { if (!SF.RECIPE[d.r]) return; CUI.rid = d.r; renderPanel(!CW.wide); snd('ui.page'); },
  cback: () => { CUI.rid = null; renderPanel(true); snd('ui.page'); } });
if (window.__SF) Object.assign(window.__SF, { CW, cwSearch, cwPanel, cwIsWide });
