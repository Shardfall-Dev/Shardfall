/* ---------- macros (Asmax 2026-12-26, "Do macros"; docs/design/MACROS.md) ----------
   A macro is a named list of ordinary actions (spells, skills, items, targets, pet orders, gear) that a player records while playing or
   builds from a list, and puts on one key. THE RULE: one press runs one step; the next press runs the next. Nothing here has a timer,
   a loop, a pause or a condition, and no step starts another: without a press nothing happens. A step is an action id run through
   src/keys.js inputRun, exactly what its own key would do, so every check of the game and, online, of the server applies to it. The
   server never runs a macro: it only keeps the list (P.kit.macros, the kit message), and gets the same single commands as from a hand.
   A press meant for a spell still being prepared (Target self and its like) says so and stays on that step, so a press is not lost.
   After MACRO_IDLE seconds without a press a macro starts at its first step again. */
const MACRO_IDLE = 30;
const MAC = { at: [], t: [], open: 0, rec: null, depth: 0, el: null, ran: null };   // at / t: each macro's next step and its last press; rec: { i, s } while recording; ran: the last step run (tests)
const macOf = i => kitOf().macros[i] || null;
const macName = i => { const m = macOf(i); return m && m.n ? m.n : 'Macro ' + (i + 1); };
/* the step the next press runs */
function macAt(i) { const m = macOf(i); if (!m || GT - (MAC.t[i] === undefined ? -1e9 : MAC.t[i]) > MACRO_IDLE || GT < MAC.t[i]) return 0; return (MAC.at[i] || 0) % m.s.length; }
/* what a step is called: { n, why } (why: it cannot be found any more) */
function macStep(id) {
  if (id.startsWith('eq:')) { const f = eqFind(id.slice(3)); return f.it ? { n: 'Equip ' + eqName(f.it) } : { n: 'Equip a missing item', why: 'That item is no longer with you.' }; }
  const a = actionOf(id); return a ? { n: a.n } : { n: 'Unknown step', why: 'This action is no longer in the game.' };
}
const macWaits = id => /^tgt:(current|last|self)$/.test(id) && !!P.prep && !P.held;   // a release pressed while the spell is still being prepared
function macRun(i) {
  if (kitLess()) return actNoOnline('Macros'); if (MAC.rec) return log('Stop recording first.', '#ffb070');
  const m = macOf(i); if (!m) return log('Macro ' + (i + 1) + ' is empty. Open Macros to record or build one.', '#ffb070');
  const k = macAt(i), id = m.s[k], st = macStep(id), wait = macWaits(id);
  MAC.t[i] = GT; MAC.at[i] = wait ? k : (k + 1) % m.s.length; MAC.ran = { i, k, id };
  if (st.why) log(macName(i) + ', step ' + (k + 1) + ': ' + st.why, '#ffb070'); else inputRun(id, 'macro');   // the one step of this press
  if (PANEL === 'macros') renderPanel();
}
/* ---- recording: what you do goes into the list as you do it; it all still happens ---- */
/* the action id of a bar entry, or null when it cannot be a step */
function macIdOf(s) { if (!s) return null; if (s.k === 'eq') return 'eq:' + s.ref; const a = actionOfBar(s); return a ? a.id : null; }
function macNote(id) {
  const r = MAC.rec; if (!r) return; if (/^(slot|vis):/.test(id || '')) { const n = +id.slice(id.indexOf(':') + 1); id = macIdOf(P.hotbar[id[0] === 'v' ? inputVis(n) : n - 1]); }
  if (!id || !SF_LOADOUT.canStep(id) || macStep(id).why) return; r.s.push(id); if (r.s.length >= SF_LOADOUT.STEPS) { log('That is ' + SF_LOADOUT.STEPS + ' steps, the most a macro holds.', '#ffe08a'); return macStop(); } macStrip();
}
/* keys, mouse buttons, the controller and the windows come through inputRun; a tap on a bar slot or a spell sign does not. depth: only the
   outermost counts (a key for a slot ends in useEntry too), so one press is one step */
const macWrap = (fn, idOf) => function () { if (MAC.rec && !MAC.depth) macNote(idOf.apply(null, arguments)); MAC.depth++; try { return fn.apply(this, arguments); } finally { MAC.depth--; } };
inputRun = macWrap(inputRun, id => id);   // eslint-disable-line no-func-assign
useEntry = macWrap(useEntry, macIdOf);   // eslint-disable-line no-func-assign
owRunEntry = macWrap(owRunEntry, macIdOf);   // eslint-disable-line no-func-assign
castSlot = macWrap(castSlot, id => 'spell:' + id);   // eslint-disable-line no-func-assign
/* the round buttons by the thumb (and a mouse click on them) do not go through inputRun: on a phone they are how you attack, so they count too */
const MAC_BTN = { 'b-atk': 'act:arm', 'b-war': 'act:war', 'b-int': 'act:interact' };
document.addEventListener('click', e => { const b = MAC.rec && !MAC.depth && e.target.closest && e.target.closest('#b-atk, #b-war, #b-int'); if (b) macNote(MAC_BTN[b.id]); }, true);
function macRecord(i) {
  if (macOf(i) && !kitSure('rec' + i, 'Press again to record over ' + macName(i) + '.')) return;
  MAC.rec = { i, s: [] }; closePanel(); macStrip(); log('Recording. Do what the macro should do, in order; use the target keys (Target self, Last target) for targets. Then press Stop.', '#ffe08a');
}
function macStop(drop) {
  const r = MAC.rec; if (!r) return; MAC.rec = null; macStrip(); MAC.open = r.i;
  if (drop || !r.s.length) { if (!drop) log('Nothing was recorded.', '#ffb070'); } else { const old = macOf(r.i); kitOf().macros[r.i] = { n: old ? old.n : '', s: r.s }; MAC.t[r.i] = undefined; log(macName(r.i) + ' saved: ' + r.s.length + (r.s.length === 1 ? ' step.' : ' steps.'), '#ffe08a'); kitChanged(); }
  uiOpen('macros');
}
function macStrip() {   // the small bar at the top while recording
  kitCss(); let el = MAC.el; if (!el) { el = MAC.el = document.createElement('div'); el.id = 'macrec'; el.setAttribute('role', 'status'); const w = document.getElementById('panel'); if (w) w.before(el); else document.body.appendChild(el); }   // before the window, with no z-index: an open window lies over the strip, never under it (its title and × stay usable)
  const r = MAC.rec; el.hidden = !r; if (!r) return;
  el.innerHTML = `<b>● Recording</b><span>${r.s.length ? r.s.length + ': ' + esc(macStep(r.s[r.s.length - 1]).n) : 'press what the macro should do'}</span>${btn('macstop', 'Stop', {}, 'ac')}${btn('macdrop', 'Cancel')}`;
  macPlace();
}
/* the strip stands under whatever else holds the top of the screen: the online bar lay over it, and Stop could not be pressed.
   Placed again by the HUD's own round (src/hudfit.js), as the target card comes and goes while recording */
function macPlace() {
  const el = MAC.el; if (!el || el.hidden) return; el.style.top = ''; const me = el.getBoundingClientRect(), home = me.top;
  const q = hfRoom(me.left, me.right, home, innerHeight, ['#me', '#topr', '#owbar', '#tgt', '#chips', '#ghost', '#obj'].map(hfRect));
  if (q.top > home) el.style.top = Math.round(q.top) + 'px';
}
/* ---- the window ---- */
function macChanged(i) { MAC.t[i] = undefined; kitChanged(); }   // an edited macro starts at its first step
function macPick() {   // every action that can be a step, by category
  const g = new Map(), add = (c, id, n) => { if (!g.has(c)) g.set(c, []); g.get(c).push([id, n]); }; let known = null; try { known = knownSpells(); } catch (_) { }
  for (const a of actionList()) if (SF_LOADOUT.canStep(a.id) && !(a.spell && known && !known.has(a.spell))) add(a.cat, a.id, a.n);
  for (const d of eqDefs()) if (!/^Missing item/.test(d[1])) add('Equip one item', d[0], d[1]);
  const cats = [...g.keys()].sort((x, y) => (ACT_CATS.indexOf(x) + 1 || 99) - (ACT_CATS.indexOf(y) + 1 || 99));
  return `<select id="macpick" aria-label="Step to add">${cats.map(c => `<optgroup label="${esc(c)}">${g.get(c).sort((x, y) => x[1].localeCompare(y[1])).map(([id, n]) => `<option value="${esc(id)}"${id === MAC.last ? ' selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}</select>`;
}
PANELS.macros = () => {
  kitCss(); if (kitLess()) return ['Macros', '<p class="note">Macros are not available on this server yet.</p>'];
  if (KITUI.lastMac && performance.now() < KITUI.holdT) return KITUI.lastMac;
  const i = MAC.open, m = macOf(i), at = macAt(i), key = pwKey('act:macro_' + (i + 1));
  let h = kitTabs('macros') + '<p class="note">A macro is a list of actions on one key. Each press does the next step; nothing runs by itself.</p>'
    + (MAC.rec ? `<div class="ktb"><span class="note">● Recording ${esc(macName(MAC.rec.i))}</span>${btn('macstop', 'Stop', {}, 'ac')}${btn('macdrop', 'Cancel')}</div>` : '')   // the strip's two, within reach of a controller, which only moves inside windows
    + '<div class="mactabs" role="group" aria-label="Macros">'
    + kitOf().macros.map((x, k) => btn('macopen', (k + 1) + (x && x.n ? ' ' + esc(x.n) : ''), { i: k }, (k === i ? 'ac' : '') + (x ? '' : ' none'))).join('') + '</div><div class="kitset">';
  if (m) {
    h += `<div class="kth"><b>${i + 1}</b><input data-macname="${i}" maxlength="${SF_LOADOUT.NAME_MAX}" value="${esc(m.n)}" placeholder="Macro ${i + 1}" autocomplete="off" aria-label="Name of macro ${i + 1}"></div>`;
    h += m.s.map((id, k) => { const s = macStep(id); return `<div class="kitrow${k === at ? ' next' : ''}"><b>${k + 1}</b><span class="nm">${esc(s.n)}${s.why ? `<span class="note">${esc(s.why)}</span>` : k === at ? '<span class="note">next press</span>' : ''}</span>${btn('macup', '▲', { k })}${btn('macdown', '▼', { k })}${btn('macdel', '×', { k })}</div>`; }).join('');
    h += `<div class="ktb"><button class="btn sm ac" data-a="macgo" data-qbid="act:macro_${i + 1}">Next step${key ? ' (' + esc(key) + ')' : ''}</button>${btn('assign', 'Slot', { k: 'act', id: 'macro_' + (i + 1) })}${btn('macrec', kitAsked('rec' + i) ? 'Sure?' : 'Record again')}${btn('macclear', kitAsked('mac' + i) ? 'Sure?' : 'Clear')}</div>`;
  } else h += `<div class="kth"><b>${i + 1}</b><span class="note" style="flex:1">Empty. Record what you do, or add steps one by one.</span>${btn('macrec', 'Record', {}, 'ac')}</div>`;
  h += '</div>' + (m && m.s.length >= SF_LOADOUT.STEPS ? `<p class="note">${SF_LOADOUT.STEPS} steps, the most a macro holds.</p>` : `<div class="kitadd">${macPick()}${btn('macadd', 'Add step')}</div>`);
  h += '<p class="note">Example: Lesser Mend, then Target self: one press prepares the spell, the next heals you. Give a macro a key with Bind keys: hover Next step and press the key.</p>';
  return KITUI.lastMac = ['Macros', h];
};
const macMove = (k, d) => { const m = macOf(MAC.open), j = k + d; if (!m || j < 0 || j >= m.s.length) return; [m.s[k], m.s[j]] = [m.s[j], m.s[k]]; macChanged(MAC.open); };
Object.assign(ACT, {
  macopen: d => { MAC.open = Math.max(0, Math.min(SF_LOADOUT.MACROS - 1, +d.i || 0)); KITUI.holdT = 0; renderPanel(); }, macgo: () => inputRun('act:macro_' + (MAC.open + 1), 'window'),
  macrec: () => macRecord(MAC.open), macstop: () => macStop(), macdrop: () => macStop(true), macup: d => macMove(+d.k, -1), macdown: d => macMove(+d.k, 1),
  macdel: d => { const m = macOf(MAC.open); if (!m) return; m.s.splice(+d.k, 1); if (!m.s.length) kitOf().macros[MAC.open] = null; macChanged(MAC.open); },
  macclear: () => { const i = MAC.open; if (!macOf(i) || !kitSure('mac' + i, 'Press again to clear ' + macName(i) + '.')) return; const n = macName(i); kitOf().macros[i] = null; log(n + ' cleared.'); macChanged(i); },
  macadd: () => { const s = document.getElementById('macpick'), i = MAC.open; if (!s || !SF_LOADOUT.canStep(s.value)) return; const m = macOf(i) || (kitOf().macros[i] = { n: '', s: [] }); if (m.s.length >= SF_LOADOUT.STEPS) return; MAC.last = s.value; m.s.push(s.value); macChanged(i); },
});
document.addEventListener('change', e => { const t = e.target; if (!P || PANEL !== 'macros' || !t || !t.dataset || t.dataset.macname === undefined) return; const m = macOf(+t.dataset.macname); if (!m) return; m.n = SF_LOADOUT.name(t.value); t.value = m.n; kitHold(); });
/* ---- the catalogue, the bar and the window's place ---- */
ACT_CATS.splice(ACT_CATS.indexOf('Equipment'), 0, 'Macros'); KB_CATS.splice(KB_CATS.indexOf('Equipment'), 0, 'Macros');
ACT_WIN.push(['macros', 'Macros', 'Macros']); KB_WIN.push(['ui:macros', 'Macros window', null]); KB_CAT_OF['ui:macros'] = 'Macros'; KB_UIOPEN['ui:macros'] = 'macros';
{ const base = actBuild; actBuild = function () {   // eslint-disable-line no-func-assign
  base();
  for (let i = 0; i < SF_LOADOUT.MACROS; i++) { const m = macOf(i); actAdd({ id: 'act:macro_' + (i + 1), n: 'Macro ' + (i + 1) + (m && m.n ? ': ' + m.n : ''), cat: 'Macros', tgt: 'as its steps', kind: 'direct', desc: 'Runs the next step of this macro: one press, one step.', icon: { item: 'blankscroll' }, bar: { k: 'act', id: 'macro_' + (i + 1) }, own: true,
    avail: () => kitLess() ? 'Not available on this server.' : macOf(i) ? '' : 'Empty: record or build it in Macros.', run: () => macRun(i) }); }
  return ACTC.list;
}; }
for (let i = 1; i <= SF_LOADOUT.MACROS; i++) AB_ACT_MARK['macro_' + i] = `<span class="abbd">M${i}</span>`;
/* a macro's slot shows its next step: that step's picture, what is left of it, and why it cannot run now */
{ const base = abInfo; abInfo = function (s) {   // eslint-disable-line no-func-assign
  const o = base.apply(this, arguments), g = s && s.k === 'act' && /^macro_(\d+)$/.exec(s.id); if (!g || !o) return o; const i = +g[1] - 1, m = macOf(i); if (!m) return o;
  const k = macAt(i), id = m.s[k], a = actionOf(id), f = id.startsWith('eq:') ? eqFind(id.slice(3)) : null, x = a && a.bar ? abInfo(a.bar) : null;
  o.name = macName(i) + ', step ' + (k + 1) + ' of ' + m.s.length + ': ' + macStep(id).n; o.sub = 'one press, one step';
  if (f && f.it) o.iconItem = f.it.id; if (x) { o.qty = x.qty; o.cd = x.cd; o.cdMax = x.cdMax; o.flags = x.flags.slice(); if (x.url) { o.url = x.url; o.badge = 'M' + (i + 1); } else o.iconItem = a.bar.k === 'item' ? a.bar.id : x.iconItem || o.iconItem; }
  return o;
}; }
if (window.__SF) Object.assign(window.__SF, { MAC, macRun, macAt, macRecord, macStop, macStep });   // tests/keys-smoke/macros.py
