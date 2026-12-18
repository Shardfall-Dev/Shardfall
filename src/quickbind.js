/* ---------- Quick Bind (controls overhaul stage C4, docs/controls/QUICK_BIND.md) ----------
   ElvUI-style binding: click "Bind keys" beside the action bar (or Options > Controls > Quick Bind), hover any bindable thing, press
   the key (or a middle / side mouse button) and the binding is made at once. It works on the action bar slots, the spellbook, the
   skills window, the backpack, pet command buttons, the Controls list and the Actions list (every action in the game, searchable and
   reachable with the Tab key). While it is on, nothing in the game runs: keys, clicks, the hotbar and the pad do nothing, and the
   only clicks that work are the ones that move around a window (circle tabs, skill groups, the backpack view, close).
   Two kinds of binding, both stored by src/keys.js:
     position: a key runs whatever sits in a bar slot (slot:1 .. slot:12), so moving a spell in the bar moves what the key does;
     direct:   a key runs one spell, skill ability, item or command wherever it sits (spell:<id>, act:<id>), so replacing the spell in
               slot 2 leaves G bound to Heal.
   The bar's slots follow the "Slots" switch in the strip: Position (default) or Action (the slot's own spell, ability or item).
   Changes show at once but are written to storage only on Save; Undo steps back one change, Cancel puts everything back. Keys live
   on this device for this character (src/keys.js); Quick Bind never touches the game, the server or the save. Equipment: other
   stages register their own buttons through qbHook(fn) (fn(element) returns a hit from qbHit(...) or null). */
const QB = { on: false, mode: 'pos', n: 0, tgt: null, snap: null, snapJson: '', undo: [], conflict: null, msg: '', discard: false, list: false, q: '', via: 'mouse', hooks: [], el: null, hl: null, tip: null, cat: null, lastEl: null };
const qbHook = fn => { if (typeof fn === 'function') QB.hooks.push(fn); };
const QB_NAV = '#qb,#qbcat,input,select,textarea,label,[data-a=mtab],[data-a=skgrp],[data-a=skview],[data-a=bagstyle],[data-a=close],[data-a=kbcat],[data-a=mdet],[data-eqmove],.ph';   // what still works while binding: moving around, never doing
const QB_WIN = { bag: 'ui:bag', journal: 'ui:journal', spells: 'ui:spells', skills: 'ui:skills', menu: 'ui:menu', map: 'ui:map', character: 'ui:character', eqwin: 'ui:character', log: 'ui:log', war: 'act:war', interact: 'act:interact', ride: 'act:ride' };
const qbCopy = () => ({ b: Object.assign({}, kbLoad()), s: Object.assign({}, kbLoad2()) });
function qbPut(o) { kbLoad(); for (const k of Object.keys(KB.cache)) delete KB.cache[k]; Object.assign(KB.cache, o.b); const s = kbLoad2(); for (const k of Object.keys(s)) delete s[k]; Object.assign(s, o.s); }
const qbChanged = () => QB.on && JSON.stringify(qbCopy()) !== QB.snapJson;
const qbDef = id => kbDefs().find(d => d[0] === id) || null;
const qbKeys = id => { const d = qbDef(id); return d ? [kbKeyAt(id, d[2], 0), kbKeyAt(id, null, 1)].filter(Boolean).map(kbLabel) : []; };
const qbSay = m => { QB.msg = m || ''; qbRender(); };
/* what the mouse or the focus is on: { id, name, el, note } (id null when there is nothing to bind, note says why) */
function qbHit(id, el, label) {
  const d = qbDef(id), a = typeof actionOf === 'function' ? actionOf(id) : null;
  if (!d) return { id: null, el, name: label || (a ? a.n : id), note: /^spell:/.test(id) ? 'Not in your spellbook yet.' : 'This cannot be bound.' };
  if (d[4]) return { id: null, el, name: d[1], note: 'Fixed key (' + kbLabel(d[2]) + '); it cannot be changed.' };
  return { id, el, name: label || d[1], cat: d[3], note: '' };
}
function qbOf(el) {
  if (!el || !el.closest || !P) return null;
  for (const h of QB.hooks) { try { const r = h(el); if (r) return r; } catch (_) { } }
  const q = el.closest('[data-qbid]'); if (q) return qbHit(q.dataset.qbid, q);
  const slot = el.closest('.abs[data-i]');
  if (slot) {
    const i = +slot.dataset.i; if (QB.mode === 'pos') return qbHit('slot:' + (i + 1), slot, 'Bar slot ' + (i + 1) + ' (position)');
    const s = P.hotbar && P.hotbar[i], a = s ? (s.k === 'item' && s.id === 'bandage' ? actionOf('act:firstaid') : actionOfBar(s)) : null;
    return a ? qbHit(a.id, slot) : { id: null, el: slot, name: 'Bar slot ' + (i + 1), note: s ? 'This shortcut has no action of its own to bind.' : 'Empty. Switch Slots to Position to bind the slot itself.' };
  }
  const pe = el.closest('[data-a=petcmd][data-c]'); if (pe) return qbHit('act:pet_' + pe.dataset.c, pe);
  const ab = el.closest('[data-a=abil][data-id]'); if (ab) return qbHit('act:' + ab.dataset.id, ab);
  const pk = el.closest('#abmenu .abl button[data-k]'); if (pk) { const a = actionOfBar({ k: pk.dataset.k, id: pk.dataset.id }); if (a) return qbHit(a.id, pk); }
  const row = el.closest('.row,.optrow'), pn = typeof PANEL !== 'undefined' ? PANEL : null;
  if (row && pn === 'spells') { const m = row.querySelector('[data-msp],[data-a=mdet][data-s]'); const sid = m && (m.dataset.msp || m.dataset.s); if (sid) return qbHit('spell:' + sid, row); }
  if (row && pn === 'skills') {
    const m = row.querySelector('[data-k]'); if (m) { const k = m.dataset.k, cov = actSkillCover()[k];
      if (cov && cov.ids.length) return qbHit(cov.ids[0], row, (SF.SKILL[k] ? SF.SKILL[k].n : k) + ': ' + (actionOf(cov.ids[0]) || {}).n);
      return { id: null, el: row, name: SF.SKILL[k] ? SF.SKILL[k].n : k, note: (cov && cov.passive) || 'A passive skill: there is nothing to press.' }; }
  }
  if (row && pn === 'keys') { const m = row.querySelector('[data-a=kbset][data-id]'); if (m) return qbHit(m.dataset.id, row); }
  const bi = el.closest('[data-a=baginspect][data-u]');
  if (bi && P.pack) { const it = findU(P.pack, bi.dataset.u); if (it) { const id = it.id === 'bandage' ? 'act:firstaid' : 'act:use_' + it.id; if (actionOf(id)) return qbHit(id, bi, SF.itemName ? SF.itemName(it) : it.id); return { id: null, el: bi, name: SF.itemName ? SF.itemName(it) : it.id, note: 'Nothing to bind on this item (equipment switching has its own shortcut).' }; } }
  const es = el.closest('[data-a=eqsel]'); if (es) return { id: null, el: es, name: 'Equipment', note: 'Equipment shortcuts are bound from the Actions list once the equipment switch is in this build.' };
  const w = el.closest('[data-a]'); if (w && QB_WIN[w.dataset.a] && !w.closest('#qb,#qbcat')) return qbHit(QB_WIN[w.dataset.a], w);
  return null;
}
/* ---------- the actions that change a binding ---------- */
function qbLabelOf(id) { const d = qbDef(id); return d ? d[1] : id; }
function qbPress(chord) {
  const t = QB.tgt; if (!t) return qbSay('Hover an action first, then press the key.');
  if (!t.id) return qbSay(t.note || 'That cannot be bound.');
  if (!chord) return qbSay('That key cannot be assigned.');
  QB.discard = false; KB.conflict = null; QB.conflict = null;
  const before = qbCopy(), bj = JSON.stringify(before), old = qbKeys(t.id)[QB.n] || '';
  const msg = kbAssign(t.id, chord, false, QB.n);
  if (KB.conflict) { QB.conflict = { id: t.id, key: chord, n: QB.n, other: KB.conflict.other, name: t.name, before }; KB.conflict = null; return qbSay(kbLabel(chord) + ' is ' + (/^mv:/.test(QB.conflict.other) ? 'a walking key' : 'already used') + ' by ' + qbLabelOf(QB.conflict.other) + '.'); }
  if (msg) return qbSay(msg);
  if (JSON.stringify(qbCopy()) !== bj) { QB.undo.push(before); if (QB.undo.length > 50) QB.undo.shift(); }
  qbRedraw(); qbSay(t.name + ': ' + kbLabel(chord) + (old && old !== kbLabel(chord) ? ' (was ' + old + ')' : ''));
  try { snd('ui.click'); } catch (_) { }
}
function qbClear() {
  const t = QB.tgt; if (!t || !t.id) return qbSay(t && t.note || 'Hover an action first.');
  const before = qbCopy(), bj = JSON.stringify(before), msg = kbAssign(t.id, null, false, QB.n); QB.conflict = null; QB.discard = false;
  if (msg) return qbSay(msg);
  if (JSON.stringify(qbCopy()) !== bj) { QB.undo.push(before); qbRedraw(); qbSay(t.name + ': key cleared.'); } else qbSay(t.name + ' has no ' + (QB.n ? 'second' : 'first') + ' key.');
}
function qbReplace() {
  const c = QB.conflict; if (!c) return; QB.conflict = null;
  const msg = kbAssign(c.id, c.key, true, c.n); if (msg) return qbSay(msg);
  QB.undo.push(c.before); qbRedraw(); qbSay(c.name + ': ' + kbLabel(c.key) + ' (taken from ' + qbLabelOf(c.other) + ')');
}
function qbCancelConflict() { if (QB.conflict) { QB.conflict = null; qbSay('Kept as it was.'); } }
function qbUndo() { const o = QB.undo.pop(); if (!o) return qbSay('Nothing to undo.'); qbPut(o); QB.conflict = null; qbRedraw(); qbSay('Undone.'); }
function qbEsc() {
  if (QB.conflict) return qbCancelConflict();
  if (qbChanged() && !QB.discard) { QB.discard = true; return qbSay('Escape again to throw the changes away, or press Save.'); }
  qbEnd(false);
}
function qbRedraw() {   // the key labels everywhere, at once
  try { if (typeof ABX !== 'undefined' && ABX.sig) { ABX.sig.fill(null); abRefresh(); } } catch (_) { }
  try { if (typeof PANEL !== 'undefined' && PANEL && !$('#panel').hidden && PANEL !== 'spells') renderPanel(); } catch (_) { }
  qbList(); qbPlace();
}
/* ---------- starting and leaving ---------- */
function qbStart() {
  if (QB.on || typeof P === 'undefined' || !P) return;
  if (typeof SCREEN !== 'undefined' && SCREEN) { log('Close the map or the screen first.', '#ffb070'); return; }
  try { KB.listen = null; KB.conflict = null; resetInput(); abPickClose(); abTipHide(); } catch (_) { }
  kbLoad(); QB.snap = qbCopy(); QB.snapJson = JSON.stringify(QB.snap); QB.undo = []; QB.conflict = null; QB.discard = false; QB.msg = ''; QB.tgt = null; QB.on = true;
  qbBuild(); document.body.classList.add('qbon'); qbRender(); qbList();
  const tab = document.querySelector('#abar .qbtab'); if (tab) tab.setAttribute('aria-pressed', 'true');
  try { snd('ui.open'); } catch (_) { }
}
function qbEnd(save) {
  if (!QB.on) return; let ok = true;
  if (save) { QB.on = false; ok = kbSave(); } else { qbPut(QB.snap); QB.on = false; }
  KB.conflict = null; QB.conflict = null; QB.tgt = null; QB.undo = [];
  for (const k of ['el', 'hl', 'tip', 'cat']) { if (QB[k]) QB[k].remove(); QB[k] = null; }
  document.body.classList.remove('qbon'); const tab = document.querySelector('#abar .qbtab'); if (tab) tab.setAttribute('aria-pressed', 'false');
  qbRedraw();
  log(save ? (ok ? 'Key bindings saved.' : KB.msg) : 'Quick Bind cancelled: your keys are as they were.', save && !ok ? '#ffb070' : undefined);
}
/* ---------- the strip, the list, the highlight ---------- */
function qbCss() {
  if (document.getElementById('qbcss')) return; const c = document.createElement('style'); c.id = 'qbcss';
  c.textContent = `#abar .qbtab{position:absolute;left:0;top:-19px;height:17px;padding:0 7px;border-radius:5px 5px 0 0;border:1px solid #120b05;background:linear-gradient(#4a3320,#2c1d10);box-shadow:0 0 0 1px #8c6b33;color:#f0d8a0;font:700 10px var(--px);letter-spacing:.04em;cursor:pointer;white-space:nowrap}
#abar .qbtab[aria-pressed=true]{background:linear-gradient(#7a5a1c,#4a3410);color:#fff3c8;box-shadow:0 0 0 1px #ffd060}
#qb{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 66px);transform:translateX(-50%);width:min(660px,96vw);z-index:70;box-sizing:border-box;padding:8px 10px;border-radius:8px;background:linear-gradient(rgba(44,28,14,.97),rgba(16,9,4,.98));border:1px solid #120b05;box-shadow:0 0 0 1px #8c6b33,0 6px 18px rgba(0,0,0,.75);color:#efe3c3;font:12px/1.35 var(--wsans,system-ui)}
#qb h4{margin:0 0 3px;font:700 14px var(--wserif,Georgia,serif);color:#f0d8a0}#qb h4 small{font:12px var(--wsans,system-ui);color:#a8977a;font-weight:400;margin-left:6px}
#qb .qbrow{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:5px}
#qb .qbrow>span{color:#a8977a;font:700 10px var(--px);letter-spacing:.06em;text-transform:uppercase}
#qb button{min-height:30px;padding:2px 9px;border-radius:4px;border:1px solid #120b05;box-shadow:0 0 0 1px #6b5230;background:#2c1d10;color:#f2dfa8;font:700 11px var(--px);cursor:pointer}
#qb button:hover:not(:disabled),#qb button:focus-visible{box-shadow:0 0 0 1px #ffd060;outline:none}#qb button:disabled{opacity:.45;cursor:default}
#qb button.on{background:#5a4a1a;color:#fff3c8;box-shadow:0 0 0 1px #ffd060}#qb button.go{background:#2f4a1c;box-shadow:0 0 0 1px #7ee08a;color:#e8ffd8}
#qb [hidden]{display:none!important}
#qb .qbmsg{min-height:16px;color:#ffd98a}#qb .qbconf{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:5px;padding:5px 7px;border-radius:5px;background:rgba(120,40,20,.35);border:1px solid #a8532e;color:#ffc9a8}
#qb kbd,#qbtip kbd{font:700 11px var(--px);color:#ffd060;background:#120b05;border:1px solid #6b5230;border-radius:3px;padding:0 4px}
#qbhl{position:fixed;z-index:71;pointer-events:none;border:2px solid #ffd060;border-radius:6px;box-shadow:0 0 12px rgba(255,208,96,.85),inset 0 0 8px rgba(255,208,96,.35);transition:left .05s,top .05s,width .05s,height .05s}
#qbhl.no{border-color:#c96a4a;box-shadow:0 0 10px rgba(201,106,74,.7)}
#qbtip{position:fixed;z-index:72;max-width:250px;padding:6px 9px;border-radius:5px;background:rgba(18,11,5,.97);border:1px solid #8c6b33;color:#efe3c3;font:12px/1.35 var(--wsans,system-ui);pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,.7)}
#qbtip b{display:block;font:700 13px var(--wserif,Georgia,serif);color:#f0d8a0}#qbtip .w{color:#ff9a6a}#qbtip small{color:#a8977a}
#qbcat{position:fixed;right:8px;top:8px;bottom:128px;width:min(290px,60vw);z-index:67;display:flex;flex-direction:column;padding:8px;border-radius:8px;background:linear-gradient(rgba(30,18,8,.97),rgba(12,7,3,.98));border:1px solid #120b05;box-shadow:0 0 0 1px #8c6b33,0 6px 18px rgba(0,0,0,.75);color:#efe3c3;font:13px var(--wsans,system-ui)}
#qbcat h4{margin:0 0 5px;font:700 13px var(--wserif,Georgia,serif);color:#f0d8a0}
#qbcat input{box-sizing:border-box;width:100%;padding:6px 8px;margin-bottom:6px;border-radius:4px;border:1px solid #6b5230;background:#120b05;color:#efe3c3;font:14px var(--wsans,system-ui)}
#qbcat .ql{overflow:auto;flex:1;display:flex;flex-direction:column;gap:2px}
#qbcat .ql .gh{margin:6px 0 2px;font:700 10px var(--px);letter-spacing:.08em;text-transform:uppercase;color:#a8977a}
#qbcat .ql button{display:flex;align-items:center;gap:6px;text-align:left;padding:4px 7px;min-height:30px;border-radius:4px;border:1px solid transparent;background:#241709;color:#efe3c3;font:13px var(--wsans,system-ui);cursor:pointer}
#qbcat .ql button:hover,#qbcat .ql button:focus-visible{border-color:#ffd060;outline:none}#qbcat .ql button kbd{margin-left:auto;font:700 10px var(--px);color:#ffd060}#qbcat .ql button.fx{opacity:.6}
@media (max-width:760px){#qb{bottom:calc(env(safe-area-inset-bottom) + 58px);padding:6px 8px}#qb h4 small{display:none}#qbcat{bottom:120px;width:min(250px,56vw)}}
@media (max-height:480px){#qbcat{bottom:8px;top:8px}#qb{bottom:calc(env(safe-area-inset-bottom) + 54px);padding:4px 8px}#qb h4{display:none}#qb .qbrow{margin-top:3px}#qb button{min-height:26px}}`;
  document.head.appendChild(c);
}
function qbBuild() {
  qbCss();
  const el = document.createElement('div'); el.id = 'qb'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Quick Bind');
  el.innerHTML = `<h4>Quick Bind<small>Hover an action, then press a key or a mouse button. Delete clears it, Escape leaves.</small></h4>
<div class="qbrow"><span>Slots</span><button type="button" data-qb="mpos">Position</button><button type="button" data-qb="mact">Action</button><span>Key</span><button type="button" data-qb="n0">First</button><button type="button" data-qb="n1">Second</button></div>
<div class="qbrow"><span>Open</span><button type="button" data-qb="o:spells">Spellbook</button><button type="button" data-qb="o:skills">Skills</button><button type="button" data-qb="o:bag">Backpack</button><button type="button" data-qb="o:char">Character</button><button type="button" data-qb="o:keys">Controls</button><button type="button" data-qb="list">Actions list</button></div>
<div class="qbconf" data-qbconf hidden></div><div class="qbmsg" role="status" aria-live="polite"></div>
<div class="qbrow"><button type="button" data-qb="undo">Undo</button><button type="button" class="go" data-qb="save">Save</button><button type="button" data-qb="cancel">Cancel</button></div>`;
  document.body.appendChild(el); QB.el = el;
  const hl = document.createElement('div'); hl.id = 'qbhl'; hl.hidden = true; document.body.appendChild(hl); QB.hl = hl;
  const tip = document.createElement('div'); tip.id = 'qbtip'; tip.hidden = true; document.body.appendChild(tip); QB.tip = tip;
  el.addEventListener('click', e => { const b = e.target.closest('button[data-qb]'); if (!b) return; const a = b.dataset.qb;
    if (a === 'mpos' || a === 'mact') QB.mode = a === 'mpos' ? 'pos' : 'act'; else if (a === 'n0' || a === 'n1') QB.n = a === 'n1' ? 1 : 0;
    else if (a === 'undo') qbUndo(); else if (a === 'save') return qbEnd(true); else if (a === 'cancel') return qbEnd(false);
    else if (a === 'list') { QB.list = !QB.list; qbList(); } else if (a === 'replace') qbReplace(); else if (a === 'keep') qbCancelConflict();
    else if (a.startsWith('o:')) { const w = a.slice(2); if (w === 'char') toggleCharacter(); else if (w === 'keys') { closeMenu && closeMenu(true); uiOpen('keys'); } else { if (PANEL === w && !$('#panel').hidden) closePanel(); else { closeMenu && closeMenu(true); uiOpen(w); } } }
    qbRender(); });
}
function qbRender() {
  if (!QB.el) return; const q = s => QB.el.querySelector(s);
  for (const [k, on] of [['mpos', QB.mode === 'pos'], ['mact', QB.mode === 'act'], ['n0', !QB.n], ['n1', !!QB.n], ['list', QB.list]]) { const b = q(`[data-qb="${k}"]`); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }
  q('[data-qb=undo]').disabled = !QB.undo.length; q('.qbmsg').textContent = QB.msg;
  const c = q('[data-qbconf]'), k = QB.conflict; c.hidden = !k;
  if (k) c.innerHTML = `<span>Give <kbd>${esc(kbLabel(k.key))}</kbd> to <b>${esc(k.name)}</b> instead of <b>${esc(qbLabelOf(k.other))}</b>?</span><button type="button" data-qb="replace" class="go">Replace</button><button type="button" data-qb="keep">Cancel</button>`;
  qbTip();
}
function qbList() {
  if (!QB.on) return; if (!QB.list) { if (QB.cat) { QB.cat.remove(); QB.cat = null; } return; }
  if (!QB.cat) {
    const m = document.createElement('div'); m.id = 'qbcat'; m.setAttribute('role', 'region'); m.setAttribute('aria-label', 'Actions list');
    m.innerHTML = '<h4>Every action</h4><input type="search" placeholder="Search an action, category or key" aria-label="Search actions" autocomplete="off" maxlength="40"><div class="ql"></div>';
    document.body.appendChild(m); QB.cat = m; const inp = m.querySelector('input'); inp.value = QB.q;
    inp.addEventListener('input', () => { QB.q = inp.value; qbList(); });
    m.addEventListener('keydown', e => { if (e.target === inp && e.key === 'ArrowDown') { const f = m.querySelector('.ql button'); if (f) { e.preventDefault(); f.focus(); } } });
  }
  const box = QB.cat.querySelector('.ql'), keep = box.scrollTop, fid = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.qbid : null, q = QB.q.trim().toLowerCase();
  let g = '', h = '';
  for (const d of kbDefs()) {
    const ks = [kbKeyAt(d[0], d[2], 0), kbKeyAt(d[0], null, 1)].filter(Boolean).map(kbLabel);
    if (q && !(d[1].toLowerCase().includes(q) || d[3].toLowerCase().includes(q) || ks.some(k => k.toLowerCase().includes(q)))) continue;
    if (d[3] !== g) { g = d[3]; h += `<div class="gh">${esc(g)}</div>`; }
    h += `<button type="button" data-qbid="${esc(d[0])}"${d[4] ? ' class="fx"' : ''}>${esc(d[1])}<kbd>${esc(ks.join(' · ') || (d[4] ? 'fixed' : ''))}</kbd></button>`;
  }
  box.innerHTML = h || '<p>Nothing matches.</p>'; box.scrollTop = keep;
  if (fid) { const f = [...box.querySelectorAll('button')].find(b => b.dataset.qbid === fid); if (f) f.focus({ preventScroll: true }); }
}
function qbPlace() {
  if (!QB.hl) return; const t = QB.tgt, el = t && t.el; if (!el || !el.isConnected) { QB.hl.hidden = true; QB.tip.hidden = true; return; }
  const r = el.getBoundingClientRect(); if (!r.width) { QB.hl.hidden = true; QB.tip.hidden = true; return; }
  Object.assign(QB.hl.style, { left: r.left - 2 + 'px', top: r.top - 2 + 'px', width: r.width + 'px', height: r.height + 'px' }); QB.hl.hidden = false; QB.hl.classList.toggle('no', !t.id);
  const tw = QB.tip.offsetWidth || 220, th = QB.tip.offsetHeight || 60; let x = Math.min(Math.max(4, r.left), innerWidth - tw - 4), y = r.top - th - 8; if (y < 4) y = Math.min(innerHeight - th - 4, r.bottom + 8);
  QB.tip.style.left = x + 'px'; QB.tip.style.top = y + 'px';
}
function qbTip() {
  if (!QB.tip) return; const t = QB.tgt; if (!t) { QB.tip.hidden = true; if (QB.hl) QB.hl.hidden = true; return; }
  const ks = t.id ? qbKeys(t.id) : [], c = QB.conflict;
  let h = `<b>${esc(t.name)}</b>` + (t.cat ? `<small>${esc(t.cat)}</small><br>` : '');
  if (t.id) h += 'Now: ' + (ks.length ? ks.map(k => `<kbd>${esc(k)}</kbd>`).join(' ') : 'no key') + `<br>Press a key to set the ${QB.n ? 'second' : 'first'} key` + (c ? `<br><span class="w">Proposed <kbd>${esc(kbLabel(c.key))}</kbd> is used by ${esc(qbLabelOf(c.other))}</span>` : '');
  else h += `<span class="w">${esc(t.note)}</span>`;
  QB.tip.innerHTML = h; QB.tip.hidden = false; qbPlace();
}
function qbSet(hit, via) {
  QB.tgt = hit; QB.via = via; if (via === 'touch') { qbRender(); return; }   // controls C12: a tap picks, and the strip says what touch can and cannot do
  if (!hit) { qbTip(); return; }
  if (QB.conflict && QB.conflict.id !== hit.id) { /* the question stays until answered */ }
  qbTip();
}
/* ---------- the events: while Quick Bind is on, nothing in the game hears the keys or the mouse ---------- */
{ const base = inputResolve; inputResolve = function (e) { return QB.on ? null : base.apply(this, arguments); }; }
{ const base = inputRun; inputRun = function () { return QB.on ? false : base.apply(this, arguments); }; }
{ const base = kbSave; kbSave = function () { return QB.on ? true : base.apply(this, arguments); }; }   // written on Save only
{ const base = kbAssign; kbAssign = function () { const r = base.apply(this, arguments); if (QB.on && !r) KB.msg = ''; return r; }; }
const qbTyping = t => !!(t && t.matches && (t.matches('input,select,textarea') || t.isContentEditable));
addEventListener('keydown', e => {
  if (!QB.on) return;
  if (qbTyping(e.target)) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); e.target.blur(); } return; }   // typing in the search box is typing
  const k = e.key, ui = e.target.closest && e.target.closest('#qb,#qbcat');
  if (k === 'Tab' || ((k === 'Enter' || k === ' ') && ui && !e.target.closest('[data-qbid]'))) { e.stopImmediatePropagation(); return; }   // Tab moves the focus (how the keyboard reaches an action); Enter and Space press a button of the strip; the game hears neither
  e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
  if (KB_MODS.has(k)) return;   // a modifier alone waits for its key
  if (k === 'Escape') return qbEsc();
  if (k === 'Enter') return QB.conflict ? qbReplace() : undefined;
  const rows = QB.cat ? [...QB.cat.querySelectorAll('.ql button')] : [], at = rows.indexOf(document.activeElement);
  if (at >= 0 && /^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End)$/.test(k) && !e.shiftKey && !e.ctrlKey && !e.altKey) {   // the keyboard walks the list; to bind an arrow key, hover the action with the mouse
    const to = k === 'ArrowDown' ? at + 1 : k === 'ArrowUp' ? at - 1 : k === 'PageDown' ? at + 8 : k === 'PageUp' ? at - 8 : k === 'Home' ? 0 : rows.length - 1;
    if (rows[Math.max(0, Math.min(rows.length - 1, to))]) rows[Math.max(0, Math.min(rows.length - 1, to))].focus(); return;
  }
  if (k === 'Delete' || k === 'Backspace') return qbClear();
  qbPress(kbChord(e));
}, true);
addEventListener('pointerdown', e => {
  if (!QB.on) return; const inUi = e.target.closest && e.target.closest(QB_NAV);
  if (e.button === 1 || e.button === 3 || e.button === 4) {   // middle and side buttons bind
    if (qbTyping(e.target)) return; e.preventDefault(); e.stopImmediatePropagation(); const h = qbOf(e.target); if (h) QB.tgt = h; qbPress(kbChord(e)); return;
  }
  if (!inUi) { if (e.pointerType === 'touch' && !qbTyping(e.target)) { QB.lastEl = e.target; qbSet(qbOf(e.target), 'touch'); }   // a tap picks what it lands on (the listener below never hears it: this one stops the event)
    e.preventDefault(); e.stopImmediatePropagation(); }   // left and right clicks do nothing in the game
}, true);
for (const ev of ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'auxclick', 'pointerup', 'dragstart', 'touchstart']) addEventListener(ev, e => {
  if (!QB.on) return; const t = e.target; if (t && t.closest && t.closest(QB_NAV)) { if (ev === 'contextmenu' || ev === 'auxclick') e.preventDefault(); return; }
  if (ev === 'touchstart' && !e.cancelable) return; e.preventDefault(); e.stopImmediatePropagation();
}, true);
addEventListener('pointermove', e => { if (!QB.on || e.pointerType === 'touch') return; if (e.target === QB.lastEl) return; QB.lastEl = e.target; qbSet(qbOf(e.target), 'mouse'); }, true);
addEventListener('pointerdown', e => { if (!QB.on || e.pointerType !== 'touch') return; QB.lastEl = e.target; qbSet(qbOf(e.target), 'touch'); }, true);   // a tap picks what the next key goes to
document.addEventListener('pointerleave', () => { if (QB.on && QB.via === 'mouse') { QB.lastEl = null; qbSet(null, 'mouse'); } });
addEventListener('focusin', e => { if (!QB.on || !QB.el) return; if (qbTyping(e.target) || e.target.closest('#qb')) return; qbSet(qbOf(e.target), 'focus'); }, true);
addEventListener('scroll', () => { if (QB.on) qbPlace(); }, true);
addEventListener('resize', () => { if (QB.on) qbPlace(); });
addEventListener('blur', () => { if (QB.on) { QB.lastEl = null; } });
/* ---------- the entry points: the tab beside the bar, and the Controls panel ---------- */
function qbTab(el) {
  if (!el || el.querySelector('.qbtab')) return; qbCss();
  const b = document.createElement('button'); b.type = 'button'; b.className = 'qbtab'; b.textContent = 'Bind keys'; b.setAttribute('aria-label', 'Bind keys: Quick Bind mode'); b.setAttribute('aria-pressed', String(QB.on)); b.title = 'Quick Bind: hover an action and press a key';
  b.addEventListener('click', e => { e.stopPropagation(); if (QB.on) qbEnd(true); else qbStart(); }); el.appendChild(b);
}
if (typeof abBuild === 'function') { const base = abBuild; abBuild = function () { const el = base.apply(this, arguments); qbTab(el); return el; }; if (typeof ABX !== 'undefined' && ABX.el) qbTab(ABX.el); }   // eslint-disable-line no-func-assign
{ const base = keysPanel; keysPanel = function () { const r = base.apply(this, arguments); if (r && r[1]) r[1] = `<div class="optrow"><span class="nm">Quick Bind<br><span class="note">Hover any action in the bar, the spellbook, skills or backpack and press the key you want. Nothing is saved until you press Save.</span></span>${btn('qbstart', 'Start Quick Bind')}</div>` + r[1]; return r; }; }
Object.assign(ACT, { qbstart: () => { closePanel(); qbStart(); } });
if (window.__SF) Object.assign(window.__SF, { QB, qbOf, qbStart, qbEnd, qbPress, qbClear, qbUndo, qbReplace, qbHook, qbChanged, qbList, kbKeyAt, kbStoreKey, knownSpells, renderPanel, closePanel });
if (window.__SF) for (const [n, g] of [['PANEL', () => PANEL], ['PTAB', () => PTAB]]) if (!(n in window.__SF)) Object.defineProperty(window.__SF, n, { get: g });   // tests/keys-smoke/quickbind.py
