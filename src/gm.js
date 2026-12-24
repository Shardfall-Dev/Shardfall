/* ---------- Game Master (v0.44): GM sign-in on the title screen and the in-game GM menu ----------
   Offline (this browser build): the title screen's "Game Master" button asks for the GM password. The page holds only a
   salted PBKDF2-SHA256 hash of it (GM_OFFLINE_HASH below), never the password. Honest limit: this build is a public web page
   and an offline single-player game, so the check is a convenience lock, not security. Anyone can read the page, try to guess
   the password against the hash on their own computer, or edit the game in the browser's developer tools (window.__SF is
   open by design). Real GM rights belong to the server: there the GM password is checked against GM_PASSWORD_HASH, a secret
   that never ships in a page (server/src/gm/, docs/server/GAME_MASTER.md). Online, the GM sign-in is in the Play Online roster.
   The GM menu: Spawn (every creature, townsfolk role and item, grouped and searchable, built from the game's own tables so new
   content appears by itself), Skills (any value, or all at once), Stats, and Player (god mode, unseen by creatures, heal,
   resurrect, gold, teleport). GM rights are kept for this tab (or this device when remembered), never in the saved game; what a
   GM spawns or changes is ordinary game state and saves as usual. The save format is unchanged. */
var GM_OFFLINE_HASH = 'pbkdf2-sha256$600000$4p0wGmpnSOFaDfCQZ1zfeQ==$ULJKOgDqYyjbEWyqC0GqkM/fLZjYvHNtZiABBEhxGS0=';   // make a new one: npm run gm:hash -- --offline
var GM = { on: false, god: false, invis: false, open: false, tab: 'spawn', cat: 'mobs', sub: null, q: '', qty: 1, mat: '', sec: '', quality: 'normal', count: 1, hue: '', busy: false, err: '', msg: '', remember: false };
const GM_KEY = 'shardfall.gm.v1';
const gmGod = () => GM.on && GM.god;
const gmUnseen = () => GM.on && GM.invis;
const gmEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
(function gmBoot() { try { const v = sessionStorage.getItem(GM_KEY) || localStorage.getItem(GM_KEY); if (v) { const s = JSON.parse(v); GM.on = s.on === true; GM.god = !!s.god; GM.invis = !!s.invis; } } catch (e) { } })();
function gmPersist() {
  const v = JSON.stringify({ on: GM.on, god: GM.god, invis: GM.invis });
  try { if (GM.on) sessionStorage.setItem(GM_KEY, v); else sessionStorage.removeItem(GM_KEY); } catch (e) { }
  try { if (GM.on && (GM.remember || localStorage.getItem(GM_KEY))) localStorage.setItem(GM_KEY, v); if (!GM.on) localStorage.removeItem(GM_KEY); } catch (e) { }
}

/* ---- the password check: PBKDF2-SHA256 in WebCrypto against the stored line (pbkdf2-sha256$iterations$salt$hash) ---- */
const gmB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function gmCheckPassword(pw, line) {
  const m = /^pbkdf2-sha256\$(\d+)\$([A-Za-z0-9+/=]+)\$([A-Za-z0-9+/=]+)$/.exec(line || ''); if (!m || typeof pw !== 'string' || !pw) return false;
  const subtle = window.crypto && crypto.subtle; if (!subtle) throw new Error('This browser blocks the password check here. Open the game over https (the GitHub Pages link) or localhost.');
  const key = await subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const want = gmB64(m[3]);
  const got = new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: gmB64(m[2]), iterations: +m[1] }, key, want.length * 8));
  let d = got.length ^ want.length; for (let i = 0; i < want.length; i++) d |= got[i] ^ want[i]; return d === 0;
}

/* ---- styles (wood, brass and parchment like the creator; a full-height sheet on a phone) ---- */
(function gmStyle() {
  const s = document.createElement('style'); s.id = 'gmcss';
  s.textContent = `#gmb{position:fixed;left:4px;bottom:30px;z-index:61;font:bold 11px Georgia,serif;padding:5px 9px;background:linear-gradient(#5a3d1c,#3a2610);color:#ffd88a;border:1px solid #c9973f;border-radius:5px;box-shadow:0 1px 4px #0008}
.mirror #gmb{left:auto;right:4px}
#gmw,#gml{position:fixed;z-index:70;color:#ecdcb8;font:13px Georgia,serif;background:#1d150d;border:2px solid #9a7434;border-radius:10px;box-shadow:0 8px 30px #000c}
#gmw{left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,96vw);height:min(640px,calc(92*var(--vh)));display:flex;flex-direction:column}
#gml{left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,92vw);padding:18px}
#gml h2,#gmw h2{margin:0;font:bold 18px Georgia,serif;color:#ffd88a}
.gmhd{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #5a4422;background:linear-gradient(#3a2814,#24180c);border-radius:8px 8px 0 0}
.gmhd .sp{flex:1}.gmtabs{display:flex;gap:4px;padding:8px 10px 0;flex-wrap:wrap}
.gmb{font:13px Georgia,serif;color:#ecdcb8;background:#3a2a16;border:1px solid #7a5a2a;border-radius:6px;padding:6px 10px;min-height:34px;cursor:pointer}
.gmb:hover{background:#4a361c}.gmb.on{background:#9a7434;color:#1d150d;border-color:#ffd88a;font-weight:bold}.gmb.pri{background:#b8862e;color:#1d150d;font-weight:bold}.gmb.warn{background:#5a2018;border-color:#a04030}
.gmb:disabled{opacity:.5}.gmbody{flex:1;overflow:auto;padding:10px 12px;-webkit-overflow-scrolling:touch}
.gmrow{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:6px 0}
.gmcats{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px}.gmcats .gmb{padding:5px 9px;min-height:30px}
.gmsubs{display:flex;gap:4px;flex-wrap:wrap;margin:4px 0 8px}.gmsubs .gmb{font-size:12px;padding:3px 8px;min-height:28px}
.gmgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
.gmit{text-align:left;display:flex;flex-direction:column;gap:2px;min-height:48px}.gmit small{color:#b8a27a;font-size:11px}
.gmh{font:bold 13px Georgia,serif;color:#ffd88a;margin:12px 0 6px;border-bottom:1px solid #4a3820;padding-bottom:3px;display:flex;align-items:center;gap:8px}
#gmw input,#gmw select,#gml input{font:14px Georgia,serif;background:#f1e4c4;color:#22180c;border:1px solid #8a6a3a;border-radius:5px;padding:6px 8px;min-height:34px;box-sizing:border-box}
#gmw input[type=number]{width:84px}#gmq{flex:1;min-width:140px}
.gmsk{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 12px}
.gmsk label{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:2px 0;border-bottom:1px dotted #3a2c18}
.gmnote{color:#b8a27a;font-size:12px;margin:6px 0}.gmerr{color:#ff9a80;margin:6px 0}.gmmsg{color:#a8e0a0;margin:6px 0}
.gmtog{display:flex;align-items:center;gap:8px;padding:6px 0}.gmtog input{width:22px;height:22px}
@media (max-width:600px){#gmw{left:0;top:0;transform:none;width:100vw;height:100%;border-radius:0;border-width:0}.gmgrid{grid-template-columns:repeat(2,1fr)}.gmsk{grid-template-columns:1fr}}
.ccgm{margin-top:14px;text-align:center}.ccgm .ccb{opacity:.85}.ccgm .ccbadge{margin-left:6px}`;
  document.head.appendChild(s);
})();

/* ---- title screen: the Game Master button (src/creation-ui.js puts gmTitleHtml() under the two modes) ---- */
function gmTitleHtml() {
  return `<div class="ccgm">${GM.on ? `<span class="ccnote">Game Master mode is on for this browser.</span> ${ccBtn('gm-off', 'Leave Game Master mode', {}, 'sm')}` : ccBtn('gm', 'Game Master sign-in', {}, 'sm')}</div>`;
}
function gmOpenLogin() {
  if (document.getElementById('gml')) return;
  const d = document.createElement('div'); d.id = 'gml'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-labelledby', 'gml-h');
  d.innerHTML = `<h2 id="gml-h">Game Master</h2><form id="gmlf" autocomplete="off"><p class="gmnote">Offline Game Master tools for this browser. Online, sign in with your account first, then use the Game Master sign-in in Play Online.</p>
    <div class="gmrow"><input id="gmpw" type="password" aria-label="Game Master password" placeholder="Game Master password" autocomplete="current-password" maxlength="256" style="flex:1"></div>
    <label class="gmtog"><input id="gmrem" type="checkbox"> Remember on this device</label>
    <div class="gmerr" id="gmlerr" role="alert"></div>
    <div class="gmrow"><button class="gmb pri" type="submit" id="gmlgo">Enter as Game Master</button><button class="gmb" type="button" id="gmlx">Cancel</button></div>
    <p class="gmnote">This offline lock keeps players out of the GM menu by accident. It is not real security: the web page is public and its code can be changed in the browser. Real GM rights are on the server.</p></form>`;
  document.body.appendChild(d); const pw = d.querySelector('#gmpw'); pw.focus();
  d.querySelector('#gmlx').onclick = () => d.remove();
  d.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') d.remove(); });
  d.querySelector('#gmlf').onsubmit = async e => {
    e.preventDefault(); const err = d.querySelector('#gmlerr'), go = d.querySelector('#gmlgo'); err.textContent = ''; go.disabled = true; go.textContent = 'Checking…';
    let ok = false; try { ok = await gmCheckPassword(pw.value, GM_OFFLINE_HASH); } catch (x) { err.textContent = x.message; }
    go.disabled = false; go.textContent = 'Enter as Game Master';
    if (!ok) { if (!err.textContent) err.textContent = 'That password is not right.'; pw.select(); return; }
    GM.on = true; GM.remember = d.querySelector('#gmrem').checked; gmPersist(); d.remove();
    if (typeof snd === 'function') snd('ui.page'); if (typeof ccRender === 'function' && document.getElementById('cc') && !P) ccRender(); gmButton();
  };
}
function gmSignOut() { GM.on = false; GM.god = false; GM.invis = false; GM.open = false; gmPersist(); const w = document.getElementById('gmw'); if (w) w.remove(); const b = document.getElementById('gmb'); if (b) b.remove(); }

/* ---- the in-game GM button and window ---- */
function gmButton() {
  if (!GM.on || !P || document.getElementById('gmb')) return;
  const b = document.createElement('button'); b.id = 'gmb'; b.type = 'button'; b.textContent = 'GM'; b.title = 'Game Master menu'; b.setAttribute('aria-label', 'Game Master menu');
  b.onclick = () => { GM.open ? gmClose() : gmOpen(); }; document.body.appendChild(b);
}
setInterval(() => { if (GM.on && P) gmButton(); }, 1000);
addEventListener('keydown', e => { if (e.key !== 'F5' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !GM.on || !P) return; e.preventDefault(); GM.open ? gmClose() : gmOpen(); });   // Shift+F5 opens or closes the GM menu for a signed-in GM only (no login bypass)   // appears once a character is in the world
function gmOpen() {
  GM.open = true; let w = document.getElementById('gmw');
  if (!w) {
    w = document.createElement('div'); w.id = 'gmw'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Game Master menu'); document.body.appendChild(w);
    w.addEventListener('click', gmClick); w.addEventListener('change', gmChange); w.addEventListener('input', gmInput);
    w.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') gmClose(); });
    w.addEventListener('pointerdown', e => e.stopPropagation());
  }
  gmRender(); if (typeof winFreePlace === 'function') winFreePlace(w, 'gmw');
}
function gmClose() { GM.open = false; const w = document.getElementById('gmw'); if (w) w.remove(); }

/* ---- the spawn catalogue, built from the game's tables at the moment the menu opens ---- */
const GM_CATS = [
  ['mobs', 'Mobs'], ['npcs', 'NPCs'], ['weapons', 'Weapons'], ['armor', 'Armor'], ['shields', 'Shields'], ['clothing', 'Clothing'], ['jewelry', 'Jewelry'],
  ['tools', 'Tools'], ['consumables', 'Potions & food'], ['reagents', 'Reagents'], ['resources', 'Resources'], ['magic', 'Scrolls & magic'], ['other', 'Other']];
const GM_ITEM_CAT = { weapon: 'weapons', armor: 'armor', shield: 'shields', clothing: 'clothing', jewelry: 'jewelry', tool: 'tools', potion: 'consumables', food: 'consumables', medic: 'consumables',
  reagent: 'reagents', alch: 'reagents', timber: 'resources', ore: 'resources', metal: 'resources', hide: 'resources', cloth: 'resources', fitting: 'resources', ammo: 'weapons', coin: 'other', scroll: 'magic', magic: 'magic' };
const gmCap = s => String(s || '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const gmSkillName = k => { const r = SF.SKILLS.find(x => x[0] === k); return r ? r[1] : gmCap(k); };
function gmMonTier(d) { return d.boss ? 'Bosses' : d.diff >= 70 ? 'Strong' : d.diff >= 45 ? 'Medium' : 'Weak'; }
function gmCatalog() {
  const out = []; const SFI = SF.ITEMS, legacy = (SF.EQ && SF.EQ.LEGACY) || {};
  for (const k of Object.keys(MON)) { const d = MON[k]; if (DRR.is(k) && !DRG.on) continue;   /* no dragon until its art is in (src/dragons.js) */ out.push({ kind: 'mon', id: k, cat: 'mobs', sub: gmMonTier(d), n: gmCap(d.n), info: `HP ${d.hp} · difficulty ${d.diff}`, sort: d.diff }); }
  const roles = {}; for (const e of ents) if (e.kind === 'npc' && e.role && !e.gone) roles[e.role] = (roles[e.role] || 0) + 1;
  for (const r of Object.keys(roles)) out.push({ kind: 'npc', id: r, cat: 'npcs', sub: /guard|captain|watch/.test(r) ? 'Guards' : (typeof LIFE_SHOP_ROLES !== 'undefined' && LIFE_SHOP_ROLES[r]) ? 'Merchants & crafters' : 'Townsfolk', n: gmCap(r), info: `${roles[r]} in the world`, sort: 0 });
  for (const k of Object.keys(SFI)) {
    const d = SFI[k]; if (d.cat === 'protected' || d.cat === 'quest' || legacy[k] || (d.slot === 'armor' && !d.fam)) continue;
    const cat = GM_ITEM_CAT[d.cat] || 'other'; let sub = gmCap(d.cat);
    if (cat === 'armor') sub = d.fam && SF.EQ.FAMILIES[d.fam] ? SF.EQ.FAMILIES[d.fam].n : 'Other armor';
    else if (cat === 'weapons') sub = d.cat === 'ammo' ? 'Ammunition' : SF.WEAPONS && d.wpn && SF.WEAPONS[d.wpn] && SF.WEAPONS[d.wpn].skill ? gmSkillName(SF.WEAPONS[d.wpn].skill) : 'Weapons';
    else if (cat === 'clothing' || cat === 'jewelry' || cat === 'shields') sub = d.slot ? gmCap(d.slot) : sub;
    else if (cat === 'magic' && /^scroll\.\d+$/.test(k)) sub = 'Spell scrolls';
    const bits = []; if (d.slot && SF.EQ.FAMILIES[d.fam]) bits.push(gmCap(d.slot)); if (d.str) bits.push('Str ' + d.str); if (d.stack) bits.push('stacks');
    out.push({ kind: 'item', id: k, cat, sub, n: SF.itemName ? SF.itemName({ id: k, qty: 1 }) : d.n, info: bits.join(' · '), sort: 0, prim: d.prim, stack: !!d.stack });
  }
  return out;
}
const gmMats = prim => prim === 'metal' ? Object.keys(SF.EQ.METAL_ARMOR) : prim === 'hide' ? Object.keys(SF.EQ.HIDES) : prim === 'wood' && SF.WOOD ? Object.keys(SF.WOOD) : [];
const gmMatName = m => SF.EQ.matLabel(m) || gmCap(m);

/* ---- rendering ---- */
function gmRender() {
  const w = document.getElementById('gmw'); if (!w || !P) return;
  const T = (id, l) => `<button type="button" class="gmb${GM.tab === id ? ' on' : ''}" data-gm="tab" data-v="${id}">${l}</button>`;
  w.innerHTML = `<div class="gmhd"><h2>Game Master</h2><span class="sp"></span>${GM.god ? '<span class="gmnote">God mode</span>' : ''}${GM.invis ? '<span class="gmnote">Unseen</span>' : ''}<button type="button" class="gmb" data-gm="close" aria-label="Close">✕</button></div>
    <div class="gmtabs">${T('spawn', 'Spawn')}${T('skills', 'Skills')}${T('stats', 'Stats')}${T('player', 'Player & world')}${typeof gmInspectHtml === 'function' ? T('inspect', 'Inspect') : ''}</div>
    <div class="gmbody" id="gmbody">${GM.msg ? `<div class="gmmsg" role="status">${gmEsc(GM.msg)}</div>` : ''}${GM.err ? `<div class="gmerr" role="alert">${gmEsc(GM.err)}</div>` : ''}${({ spawn: gmSpawnHtml, skills: gmSkillsHtml, stats: gmStatsHtml, player: gmPlayerHtml, inspect: typeof gmInspectHtml === 'function' ? gmInspectHtml : gmSpawnHtml })[GM.tab]()}</div>`;
  if (GM.tab === 'spawn' && GM._focusQ) { const q = w.querySelector('#gmq'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } GM._focusQ = false; }
}
function gmSpawnHtml() {
  const all = gmCatalog(), q = GM.q.trim().toLowerCase();
  const list = q ? all.filter(x => x.n.toLowerCase().includes(q) || x.id.toLowerCase().includes(q) || x.sub.toLowerCase().includes(q)) : all.filter(x => x.cat === GM.cat);
  const subs = [...new Set(list.map(x => x.sub))].sort((a, b) => GM.cat === 'mobs' && !q ? ['Weak', 'Medium', 'Strong', 'Bosses'].indexOf(a) - ['Weak', 'Medium', 'Strong', 'Bosses'].indexOf(b) : a.localeCompare(b));
  const shown = GM.sub && subs.includes(GM.sub) && !q ? [GM.sub] : subs;
  const cats = GM_CATS.filter(([id]) => all.some(x => x.cat === id)).map(([id, l]) => `<button type="button" class="gmb${!q && GM.cat === id ? ' on' : ''}" data-gm="cat" data-v="${id}">${l} <small>${all.filter(x => x.cat === id).length}</small></button>`).join('');
  const isItems = q ? list.some(x => x.kind === 'item') : !['mobs', 'npcs'].includes(GM.cat);
  const opts = isItems ? `<div class="gmrow"><span>Amount</span>${[1, 10, 100].map(n => `<button type="button" class="gmb${GM.qty === n ? ' on' : ''}" data-gm="qty" data-v="${n}">${n}</button>`).join('')}
      <span style="margin-left:8px">Quality</span><select data-gm="quality" aria-label="Quality">${['low', 'normal', 'exceptional'].map(k => `<option value="${k}"${GM.quality === k ? ' selected' : ''}>${SF.EQ.QUALITY[k].n}</option>`).join('')}</select>
      <span style="margin-left:8px">Material</span><select data-gm="mat" aria-label="Material"><option value="">Default</option><optgroup label="Metals">${gmMats('metal').map(m => `<option value="${m}"${GM.mat === m ? ' selected' : ''}>${gmEsc(gmMatName(m))}</option>`).join('')}</optgroup><optgroup label="Leathers and hides">${gmMats('hide').map(m => `<option value="${m}"${GM.mat === m ? ' selected' : ''}>${gmEsc(gmMatName(m))}</option>`).join('')}</optgroup>${gmMats('wood').length ? `<optgroup label="Woods">${gmMats('wood').map(m => `<option value="${m}"${GM.mat === m ? ' selected' : ''}>${gmEsc(gmMatName(m))}</option>`).join('')}</optgroup>` : ''}</select>
      <span style="margin-left:8px">Studs</span><select data-gm="sec" aria-label="Stud metal"><option value="">Iron</option>${gmMats('metal').filter(m => m !== 'iron').map(m => `<option value="${m}"${GM.sec === m ? ' selected' : ''}>${gmEsc(gmMatName(m))}</option>`).join('')}</select></div>
      <p class="gmnote">Items go into your backpack (or at your feet when it is full). Material applies to pieces made of it: metals for metal armor and weapons, leathers for leather armor, woods for bows, crossbows, staves, clubs and the wooden shield. Studs are the rivet metal of studded leather. Tools, the buckler, bone, dragon and cloth have a fixed material; a row says so when your choice does not apply.</p>`
    : `<div class="gmrow"><span>How many</span>${[1, 3, 5].map(n => `<button type="button" class="gmb${GM.count === n ? ' on' : ''}" data-gm="count" data-v="${n}">${n}</button>`).join('')}<button type="button" class="gmb warn" data-gm="clearspawn">Remove what I spawned</button>
      <span style="margin-left:8px">Rare coat</span><select data-gm="hue" aria-label="Rare coat"><option value="">Ordinary</option>${Object.keys(SF_RAREHUES.HUES).map(h => `<option value="${h}"${GM.hue === h ? ' selected' : ''}>${gmEsc(SF_RAREHUES.HUES[h].n + ' (' + SF_RAREHUES.gradeName(h) + ')')}</option>`).join('')}</select></div>
      <p class="gmnote">They appear a few steps from you. A rare coat goes only on a tameable animal that can wear it (an event prize; cosmetic).${GM.god ? '' : ' Turn on god mode in Player &amp; world if you want to watch them safely.'}</p>`;
  const gmLabel = x => x.kind === 'item' ? gmLabelOf(x.id) : x.n;   // the row shows what a click will make: chosen material, studs and quality
  const gmNote = x => x.kind === 'item' ? gmFit(x.id).notes.join(' · ') : '';
  const groups = shown.map(s => {
    const xs = list.filter(x => x.sub === s).sort((a, b) => a.sort - b.sort || a.n.localeCompare(b.n));
    const fam = !q && GM.cat === 'armor' ? Object.keys(SF.EQ.FAMILIES).find(k => SF.EQ.FAMILIES[k].n === s) : null;
    const set = !q && GM.cat === 'armor' && xs.length > 1 ? `<button type="button" class="gmb" data-gm="set" data-v="${gmEsc(s)}" title="One of every piece listed here">${fam === 'helm' ? 'All helmets' : 'Whole set'}</button>${fam && gmSuitIds(fam) ? `<button type="button" class="gmb pri" data-gm="suit" data-v="${fam}" title="${gmEsc(gmSuitIds(fam).map(id => SF.ITEMS[id].n).join(', '))}">Full suit</button>` : ''}` : '';
    return `<div class="gmh">${gmEsc(s)} <small class="gmnote">${xs.length}</small>${set}</div><div class="gmgrid">${xs.map(x => `<button type="button" class="gmb gmit" data-gm="spawn" data-k="${x.kind}" data-v="${gmEsc(x.id)}"><span>${gmEsc(gmLabel(x))}</span>${x.info || gmNote(x) ? `<small>${gmEsc([x.info, gmNote(x)].filter(Boolean).join(' · '))}</small>` : ''}</button>`).join('')}</div>`;
  }).join('');
  return `<div class="gmrow"><input id="gmq" type="search" placeholder="Search everything (orc, plate, bandage…)" value="${gmEsc(GM.q)}" aria-label="Search"></div>
    <div class="gmcats">${cats}</div>${!q && subs.length > 1 ? `<div class="gmsubs"><button type="button" class="gmb${!GM.sub ? ' on' : ''}" data-gm="sub" data-v="">All</button>${subs.map(s => `<button type="button" class="gmb${GM.sub === s ? ' on' : ''}" data-gm="sub" data-v="${gmEsc(s)}">${gmEsc(s)}</button>`).join('')}</div>` : ''}
    ${opts}${groups || '<p class="gmnote">Nothing matches.</p>'}`;
}
function gmSkillsHtml() {
  const tot = SF.totalSkill(P);
  return `<div class="gmrow"><span>Set every skill to</span><input type="number" id="gmall" min="0" max="100" step="0.1" value="${GM.allv != null ? GM.allv : 100}"><button type="button" class="gmb pri" data-gm="skillall">Apply to all</button>
      ${[0, 50, 100].map(v => `<button type="button" class="gmb" data-gm="skillall" data-v="${v}">All ${v}</button>`).join('')}</div>
    <p class="gmnote">Total ${(tot / 10).toFixed(1)} of the normal ${(SF.SKILL_CAP / 10).toFixed(0)} cap.${tot > SF.SKILL_CAP ? ' You are above the cap: everything works, but skills will not rise from use until you are back under it.' : ''} Changes apply at once and save.</p>
    <div class="gmsk">${SF.SKILLS.map(([k, n]) => `<label><span>${gmEsc(n)}</span><input type="number" min="0" max="100" step="0.1" data-gm="skill" data-k="${k}" value="${(P.skills[k] ? P.skills[k].v / 10 : 0).toFixed(1)}" aria-label="${gmEsc(n)}"></label>`).join('')}</div>`;
}
function gmStatsHtml() {
  const b = SF.STATS.natural(P);
  return `<p class="gmnote">Strength, dexterity and intelligence go from ${SF.STAT_MIN} to ${SF.STAT_MAX} each, ${SF.STAT_CAP} in total (the game trims anything above that when it loads).</p>
    <div class="gmsk">${SF.STATS.KEYS.map(k => `<label><span>${SF.STATS.NAME[k]}</span><input type="number" min="${SF.STAT_MIN}" max="${SF.STAT_MAX}" step="1" data-gm="stat" data-k="${k}" value="${b[k]}"></label>`).join('')}</div>
    <div class="gmrow"><button type="button" class="gmb" data-gm="statpre" data-v="100,100,25">Warrior 100/100/25</button><button type="button" class="gmb" data-gm="statpre" data-v="25,100,100">Mage 25/100/100</button><button type="button" class="gmb" data-gm="statpre" data-v="75,75,75">Even 75/75/75</button></div>
    <p class="gmnote">Total now ${SF.STATS.total(P)} / ${SF.STAT_CAP}. Health ${Math.floor(P.hp)} / ${SF.maxHp(P)}, stamina ${Math.floor(P.stam)} / ${SF.maxStam(P)}, mana ${Math.floor(P.mana)} / ${SF.maxMana(P)}.</p>`;
}
function gmPlaces() {
  const out = SHRINES.map(s => ({ id: 'sh:' + s.id, n: s.n, x: s.x + .5, y: s.y + 1.7 }));
  for (const t of (typeof ANN !== 'undefined' && ANN.towns) || []) { if (out.some(o => o.id === 'sh:' + t.id)) continue; let c = null; try { c = typeof lifeTownGeo === 'function' && LIFE_TOWNS[t.id] ? lifeTownGeo(t.id).center : null; } catch (e) { } c = c || t; if (Number.isFinite(c.x)) out.push({ id: 't:' + t.id, n: t.n || t.name || gmCap(t.id), x: c.x, y: c.y }); }
  return out;
}
function gmPlayerHtml() {
  return `<div class="gmh">Powers</div>
    <label class="gmtog"><input type="checkbox" data-gm="god"${GM.god ? ' checked' : ''}> God mode: nothing can hurt you</label>
    <label class="gmtog"><input type="checkbox" data-gm="invis"${GM.invis ? ' checked' : ''}> Unseen: creatures do not notice you</label>
    <div class="gmrow"><button type="button" class="gmb pri" data-gm="heal">Heal fully</button>${P.ghost ? '<button type="button" class="gmb pri" data-gm="res">Resurrect</button>' : ''}<button type="button" class="gmb" data-gm="killnear">Kill nearby hostiles</button></div>
    <div class="gmh">Gold</div><div class="gmrow">${[100, 1000, 10000].map(n => `<button type="button" class="gmb" data-gm="gold" data-v="${n}">+${n.toLocaleString()} gold</button>`).join('')}</div>
    <div class="gmh">Teleport</div><div class="gmgrid">${gmPlaces().map(p => `<button type="button" class="gmb gmit" data-gm="tp" data-v="${p.id}"><span>${gmEsc(p.n)}</span><small>${Math.round(p.x)}, ${Math.round(p.y)}</small></button>`).join('')}</div>
    <div class="gmrow"><span>Coordinates</span><input type="number" id="gmtx" value="${Math.round(P.x)}" aria-label="x"><input type="number" id="gmty" value="${Math.round(P.y)}" aria-label="y"><button type="button" class="gmb" data-gm="tpxy">Go</button></div>
    <div class="gmh">Hearthwake (winter event)</div><div class="gmrow">${['auto', 'on', 'off'].map(m => `<button type="button" class="gmb${(typeof hwMode === 'function' ? hwMode() : 'auto') === m ? ' pri' : ''}" data-gm="hearthwake" data-v="${m}">${m === 'auto' ? 'By the calendar' : m === 'on' ? 'Force on' : 'Force off'}</button>`).join('')}</div>
    <p class="gmnote">Now ${typeof hwOn === 'function' && hwOn() ? 'running' : 'not running'}. Offline this is kept in this browser only; online, use Game Master in the online menu (it sets the whole realm).</p>
    <div class="gmh">Session</div><div class="gmrow"><button type="button" class="gmb" data-gm="save">Save now</button><button type="button" class="gmb warn" data-gm="signout">Leave Game Master mode</button></div>
    <p class="gmnote">God mode and Unseen are Game Master settings, not part of your saved character. Offline, this GM lock is a convenience, not security.</p>`;
}

/* ---- actions ---- */
const gmSay = (m, err) => { GM.msg = err ? '' : m; GM.err = err ? m : ''; if (typeof log === 'function' && !err) log('[GM] ' + m, '#ffd88a'); };
function gmStandNear(x, y) {
  if (canStand(P, x, y)) return { x, y };
  for (let r = .5; r <= 14; r += .5) for (let a = 0; a < 16; a++) { const nx = x + Math.cos(a / 8 * Math.PI) * r, ny = y + Math.sin(a / 8 * Math.PI) * r; if (canStand(P, nx, ny)) return { x: nx, y: ny }; }
  return null;
}
function gmTeleport(x, y, label) {
  const d = gmStandNear(x, y); if (!d) return gmSay('No open ground there.', true);
  if (typeof moveWithFollowers === 'function') moveWithFollowers(d); else { P.x = d.x; P.y = d.y; }
  if (typeof onPlayerMoved === 'function') try { onPlayerMoved(); } catch (e) { }
  gmSay('Teleported to ' + (label || Math.round(d.x) + ', ' + Math.round(d.y)) + '.');
}
/* what a spawn really makes for the chosen Material, Studs and Quality: the options that fit the item, and a note for each that does not */
const GM_TOOL_NOTE = 'fixed material and quality';
function gmFit(id) {
  const d = SF.ITEMS[id]; const fit = { mat: undefined, sec: undefined, quality: 'normal', notes: [] }; if (!d || d.stack) return fit;
  const gear = SF.EQ.isGear(id) || SF.WEARABLE(id);
  if (!gear) { if (GM.mat || GM.quality !== 'normal') fit.notes.push(GM_TOOL_NOTE); return fit; }
  fit.quality = GM.quality;
  const mats = gmMats(d.prim);
  if (GM.mat && mats.includes(GM.mat)) fit.mat = GM.mat;
  else if (GM.mat) fit.notes.push(d.fixedMat ? 'always ' + gmMatName(d.fixedMat).toLowerCase() : !d.prim ? 'fixed material' : gmMatName(GM.mat) + ' does not fit (' + (d.prim === 'hide' ? 'leather' : d.prim) + ' only)');
  if (d.sec) fit.sec = GM.sec && gmMats('metal').includes(GM.sec) ? GM.sec : undefined;
  return fit;
}
function gmItemName(it) {   // quality and material as the item really carries them (wood weapons have no material word in their base name)
  const d = SF.ITEMS[it.id]; let n = SF.EQ.fullName(it);
  if (d && !d.fam && !d.base && d.prim === 'wood' && it.material) { const q = n.match(/^(Exceptional |Poor )/); n = (q ? q[1] : '') + SF.matName(it.material) + ' ' + (q ? n.slice(q[1].length) : n).replace(/^./, c => c.toLowerCase()); }
  return n;
}
function gmLabelOf(id) { const d = SF.ITEMS[id]; if (!d || d.stack || !(SF.EQ.isGear(id) || SF.WEARABLE(id))) return SF.itemName({ id, qty: 1 }); const f = gmFit(id); return gmItemName({ id, qty: 1, quality: f.quality, material: f.mat }); }
function gmGive(id, set) {
  const d = SF.ITEMS[id]; if (!d) return 0;
  if (d.stack) { give(id, GM.qty); return GM.qty; }
  const f = gmFit(id), n = set ? 1 : GM.qty; let made = 0;
  for (let i = 0; i < Math.min(n, 100); i++) {
    const it = SF.EQ.isGear(id) || SF.WEARABLE(id) ? SF.EQ.make(id, { material: f.mat, sec: f.sec, quality: f.quality, origin: 'gm' }) : SF.newItem(id, 1);
    const r = SF.addItem(P.pack, it, cap()); if (!r.ok) dropPile(it); made++; GM.lastItem = it;
  }
  return made;
}
function gmSpawn(kind, id) {
  if (kind === 'mon') {
    const hue = GM.hue && SF_RAREHUES.eligible(SF, id, MON[id]) && SF_RAREHUES.ok(id, GM.hue) ? GM.hue : null;   // owner 12-19: a rare coat for an event (shared/rarehues.js)
    let n = 0; for (let i = 0; i < GM.count; i++) { const a = i / GM.count * Math.PI * 2; const e = spawnMon(id, 3 * Math.cos(a), 3 * Math.sin(a)); if (e) { e.gmSpawned = true; n++; if (hue) { e.hue = hue; e.name = SF_RAREHUES.name(hue, MON[id].n); } } }
    return gmSay(`Spawned ${n} ${MON[id] ? SF_RAREHUES.name(hue, MON[id].n) : id}.` + (GM.hue && !hue ? ` That ${MON[id] ? MON[id].n : id} cannot wear that coat (it can: ${SF_RAREHUES.eligible(SF, id, MON[id]) ? SF_RAREHUES.list(id).join(', ') : 'none'}).` : ''));
  }
  if (kind === 'npc') {
    let n = 0; for (let i = 0; i < GM.count; i++) { const a = i / GM.count * Math.PI * 2; const p = gmStandNear(P.x + 2.5 * Math.cos(a), P.y + 2.5 * Math.sin(a)); if (!p) continue;
      addEnt({ kind: 'npc', role: id, dev: true, gmSpawned: true, name: gmCap(id) + ' (GM)', x: p.x, y: p.y, sect: 0, home: { x: p.x, y: p.y } }); n++; }
    return gmSay(`Spawned ${n} ${gmCap(id).toLowerCase()}. They stand where they appear and do not save.`);
  }
  const k = gmGive(id), f = gmFit(id); gmSay(`Added ${k} × ${GM.lastItem && GM.lastItem.id === id ? gmItemName(GM.lastItem) : gmLabelOf(id)}.${f.notes.length ? ' (' + f.notes.join('; ') + ')' : ''}`);
  if (typeof eqChanged === 'function') eqChanged(); save();
}
/* a full suit: one piece for every slot of the family, with a helmet where the family has none (so it can be worn at once) */
const GM_SUIT_HELM = { studded: 'leather_cap', ringmail: 'open_helm', plate: 'plate_helm' };
function gmSuitIds(fam) {
  if (!SF.EQ.FAMILIES[fam] || ['helm', 'shield', 'jewelry'].includes(fam)) return null;
  const ids = SF.EQ.DEFS.filter(d => d.fam === fam).map(d => d.id); if (GM_SUIT_HELM[fam]) ids.push(GM_SUIT_HELM[fam]);
  const seen = {}; return ids.filter(id => { const sl = SF.ITEMS[id].slot; if (seen[sl]) return false; seen[sl] = 1; return true; });   // boots before shoes: one pair of feet
}
function gmSuit(fam) {
  const ids = gmSuitIds(fam); if (!ids) return;
  for (const id of ids) gmGive(id, true); if (typeof eqChanged === 'function') eqChanged(); save();
  gmSay(`Added a full ${SF.EQ.FAMILIES[fam].n.toLowerCase()} suit, one piece per slot (${ids.length}): ${ids.map(id => gmLabelOf(id)).join(', ')}.`);
}
function gmSet(sub) {
  const ids = gmCatalog().filter(x => x.kind === 'item' && x.cat === 'armor' && x.sub === sub).map(x => x.id);
  for (const id of ids) gmGive(id, true); if (typeof eqChanged === 'function') eqChanged(); save();
  gmSay(`Added a whole ${sub.toLowerCase()} set (${ids.length} pieces).`);
}
function gmSetSkill(k, v) {
  if (!P.skills[k]) return; const t = Math.round(Math.max(0, Math.min(100, +v || 0)) * 10); P.skills[k].v = t;
}
function gmApplyStats(vals) {
  const b = SF.STATS.natural(P), keys = SF.STATS.KEYS;
  const want = keys.map((k, i) => Math.round(Math.max(SF.STAT_MIN, Math.min(SF.STAT_MAX, +vals[i] || SF.STAT_MIN))));
  const tot = want.reduce((a, x) => a + x, 0); if (tot > SF.STAT_CAP) return gmSay(`That totals ${tot}; the most is ${SF.STAT_CAP}. Lower one of them first.`, true);
  keys.forEach((k, i) => { b[k] = want[i]; });
  P.hp = Math.min(P.hp, SF.maxHp(P)); P.stam = Math.min(P.stam, SF.maxStam(P)); P.mana = Math.min(P.mana, SF.maxMana(P));
  save(); gmSay(`Stats set to ${want.join(' / ')}.`);
}
function gmClick(e) {
  const t = e.target.closest('[data-gm]'); if (!t || t.tagName === 'INPUT' || t.tagName === 'SELECT') return; const a = t.dataset.gm, v = t.dataset.v; GM.msg = ''; GM.err = '';
  if (a === 'close') return gmClose();
  if (a === 'tab') GM.tab = v;
  else if (typeof gmInspectClick === 'function' && gmInspectClick(a, t)) { /* the item inspector (src/gm-inspect.js) */ }
  else if (a === 'cat') { GM.cat = v; GM.sub = null; GM.q = ''; }
  else if (a === 'sub') GM.sub = v || null;
  else if (a === 'qty') GM.qty = +v;
  else if (a === 'count') GM.count = +v;
  else if (a === 'spawn') gmSpawn(t.dataset.k, v);
  else if (a === 'set') gmSet(v);
  else if (a === 'suit') gmSuit(v);
  else if (a === 'clearspawn') { let n = 0; for (const x of ents.slice()) if (x.gmSpawned) { rmEnt(x); n++; } gmSay(`Removed ${n}.`); }
  else if (a === 'skillall') { const val = v != null ? +v : +(document.getElementById('gmall') || {}).value; GM.allv = val; for (const [k] of SF.SKILLS) gmSetSkill(k, val); save(); gmSay(`Every skill set to ${(Math.round(Math.max(0, Math.min(100, val || 0)) * 10) / 10).toFixed(1)}.`); }
  else if (a === 'statpre') gmApplyStats(v.split(','));
  else if (a === 'heal') { P.hp = SF.maxHp(P); P.stam = SF.maxStam(P); P.mana = SF.maxMana(P); P.poison = null; gmSay('Fully healed.'); }
  else if (a === 'res') { if (P.ghost) resurrect(null); P.hp = SF.maxHp(P); P.stam = SF.maxStam(P); P.mana = SF.maxMana(P); gmSay('Resurrected.'); }
  else if (a === 'killnear') { let n = 0; for (const m of ents.slice()) if (m.kind === 'mon' && !m.dead && !m.gone && m.hp > 0 && dist(m, P) <= 14 && !(m.tamed || m.owner)) { killMon(m, P); n++; } gmSay(`Killed ${n} nearby.`); }
  else if (a === 'hearthwake') { if (typeof hwSetMode === 'function') hwSetMode(v); gmSay(`Hearthwake: ${v === 'auto' ? 'by the calendar' : 'forced ' + v} (${typeof hwOn === 'function' && hwOn() ? 'running' : 'not running'}).`); }
  else if (a === 'gold') { give('gold', +v); save(); gmSay(`Added ${(+v).toLocaleString()} gold.`); }
  else if (a === 'tp') { const p = gmPlaces().find(x => x.id === v); if (p) gmTeleport(p.x, p.y, p.n); }
  else if (a === 'tpxy') gmTeleport(+document.getElementById('gmtx').value, +document.getElementById('gmty').value);
  else if (a === 'save') { const ok = save() !== false; gmSay(ok ? 'Saved.' : 'Save failed.', !ok); }
  else if (a === 'signout') { gmSignOut(); return; }
  gmRender();
}
function gmChange(e) {
  const t = e.target, a = t.dataset.gm; if (!a) return; GM.msg = ''; GM.err = '';
  if (a === 'god') { GM.god = t.checked; gmPersist(); gmSay(GM.god ? 'God mode on.' : 'God mode off.'); }
  else if (a === 'invis') { GM.invis = t.checked; gmPersist(); gmSay(GM.invis ? 'Creatures no longer notice you.' : 'Creatures can see you again.'); }
  else if (a === 'quality') GM.quality = t.value;
  else if (a === 'hue') GM.hue = t.value;
  else if (a === 'mat') GM.mat = t.value;
  else if (a === 'sec') GM.sec = t.value;
  else if (a === 'skill') { gmSetSkill(t.dataset.k, t.value); save(); gmSay(`${gmSkillName(t.dataset.k)} set to ${(P.skills[t.dataset.k].v / 10).toFixed(1)}.`); }
  else if (a === 'stat') { const vals = SF.STATS.KEYS.map(k => k === t.dataset.k ? t.value : SF.STATS.natural(P)[k]); gmApplyStats(vals); }
  else return;
  gmRender();
}
function gmInput(e) { if (e.target.id === 'gmq') { GM.q = e.target.value; GM._focusQ = true; gmRender(); } }
window.__GM = { state: GM, give: gmGive, suit: gmSuit, suitIds: gmSuitIds, fit: gmFit, itemName: gmItemName, check: gmCheckPassword, open: gmOpen, close: gmClose, login: gmOpenLogin, signOut: gmSignOut, catalog: gmCatalog, places: gmPlaces };   // test hook (tests/gm-smoke); not a security boundary
if (typeof winFree === 'function') winFree('#gmw', '.gmhd', 'gmw');   // the Game Master window moves by its title bar too
