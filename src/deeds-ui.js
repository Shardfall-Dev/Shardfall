/* ================= Deeds: the journal's page of what you have done (src/deeds-ui.js, docs/design/DEEDS.md) =================
   The deeds and their rules are SF.DEEDS (src/deeds.js), shared with the server. Offline this page counts for itself and keeps the
   state with the character (P.cx.deeds, additive: an old save starts with none). Online the server counts and says
   (combat { k: 'deeds' }); nothing here does. It never says how many others have done a deed. */
const DEEDUI = { st: null, facts: null, asked: 0, next: 0, before: false };   // before: a character no deeds were ever kept for, until its first look
/* the state in hand, cleaned once when it is new to the page (a loaded save, another character) */
function deedState() { if (!P.cx) P.cx = {}; if (!P.cx.deeds) DEEDUI.before = true; else if (P.cx.deeds !== DEEDUI.st) DEEDUI.before = false; if (!P.cx.deeds || P.cx.deeds !== DEEDUI.st) DEEDUI.st = P.cx.deeds = SF.DEEDS.clean(P.cx.deeds); return DEEDUI.st; }
function deedFacts() {
  if (typeof ONW !== 'undefined' && ONW && DEEDUI.facts) return DEEDUI.facts;
  return SF.DEEDS.facts(P.skills, Object.assign({}, gqAll(), Q().beacon >= 3 ? { LQ1: { s: 'done' } } : {}), { court: ((P.cx || {}).abAud || {}).n > 0, house: typeof HO !== 'undefined' && HO.list.length > 0 });
}
const deedNow = () => Math.floor(Date.now() / 1000), deedOnline = () => !!(typeof ONW !== 'undefined' && ONW);
/* a deed is done: one line, once */
function deedsDone(ids) {
  const L = ids.map(id => SF.DEEDS.BY[id]).filter(Boolean); if (!L.length) return;
  for (const d of L.slice(0, 3)) logKeep(`Deed done: ${d.n}.${d.title ? ` You may wear the title “${d.title}” (Journal, Deeds).` : ''}`, '#ffe08a', 20);
  if (L.length > 3) log(`And ${L.length - 3} more: see Deeds in the journal.`, '#ffe08a');
  try { snd('quest.complete'); } catch (e) { }
  if (PANEL === 'journal') renderPanel();
}
const deedsBefore = n => logKeep(`Your journal keeps your deeds now. ${n} ${n === 1 ? 'is' : 'are'} already done.`, '#ffe08a', 20);
/* offline: what the game's own events say (game.js questEvent, killMon, treasureUp) */
function deedNote(e) { if (!P || deedOnline()) return; const r = SF.DEEDS.note(deedState(), e, deedNow()); if (r.got.length) deedsDone(r.got); }
/* offline: what skills, finished work, the audience and a house show, every few seconds */
function deedTick() {
  if (!P || GT < DEEDUI.next && DEEDUI.next - GT < 6 && P.cx && P.cx.deeds === DEEDUI.st) return; DEEDUI.next = GT + 5;
  const st = deedState(), first = DEEDUI.before; DEEDUI.before = false; const got = SF.DEEDS.sync(st, deedFacts(), first ? 1 : deedNow());
  if (got.length) first ? deedsBefore(got.length) : deedsDone(got);
}
/* online: the server's word */
function owDeeds(p) {
  if (!p.st || typeof p.st !== 'object') return;
  DEEDUI.st = P.cx.deeds = SF.DEEDS.clean(p.st); DEEDUI.facts = p.facts && typeof p.facts === 'object' ? p.facts : null;
  if (Array.isArray(p.got)) deedsDone(p.got); else if (p.old > 0) deedsBefore(p.old | 0);
  if (PANEL === 'journal') renderPanel();
  if (typeof renderEqWin === 'function') renderEqWin();
}

const deedDay = t => t > 1 ? new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
function deedRow(d, st, facts) {
  const D = SF.DEEDS, done = !!st.d[d.id], have = D.have(d, st, facts), day = done ? deedDay(st.d[d.id]) : '', num = v => v.toLocaleString('en-GB');
  let h = `<div class="dd${done ? ' ok' : ''}"><i class="dd-mk" aria-hidden="true">${done ? '✓' : ''}</i><div class="dd-b"><div class="dd-h"><b>${esc(d.n)}</b>${done ? `<span class="note">${day || 'done'}</span>` : d.need > 1 ? `<span class="note">${num(have)} of ${num(d.need)}</span>` : ''}</div><p>${esc(d.how)}</p>`;
  if (!done && d.need > 1) h += `<span class="dd-bar" role="img" aria-label="${num(have)} of ${num(d.need)}"><i style="width:${(have / d.need * 100).toFixed(1)}%"></i></span>`;
  if (d.names) { const N = D[d.names], met = Object.keys(N).filter(k => st.m['b:' + k]); if (met.length && (!done || d.names === 'FOES')) h += `<p class="dd-n">Defeated: ${met.map(k => esc(N[k])).join(', ')}.</p>`; }
  if (d.title) h += `<p class="dd-t">Title: <b>${esc(d.title)}</b></p>`;
  return h + '</div></div>';
}
function deedsJournal() {
  const D = SF.DEEDS, st = deedState(), facts = deedFacts(), on = deedOnline(), honour = SF.CREATION.honourOf(P), craft = SF.CREATION.craftTitle(P);
  const mine = D.titles(st, honour), worn = st.w || (honour ? D.BETA : D.NONE), list = D.LIST.filter(d => on || !d.online || st.d[d.id]), n = list.filter(d => st.d[d.id]).length;
  let h = `<div class="dworn"><p class="jn-k">You are known as</p><p class="dw-t">${esc(P.name)}, ${esc(SF.CREATION.title(P))}</p>`;
  h += mine.length ? `<div class="dw-l" role="group" aria-label="Title to wear">${mine.map(([id, t]) => `<button class="btn sm${worn === id ? ' ac' : ''}" data-a="dwear" data-t="${id}" aria-pressed="${worn === id}">${esc(t)}</button>`).join('')}<button class="btn sm${worn === D.NONE ? ' ac' : ''}" data-a="dwear" data-t="${D.NONE}" aria-pressed="${worn === D.NONE}">Skill title only</button></div>`
    : `<p class="note">Harder deeds earn a title to wear in front of “${esc(craft)}”. Titles are for show: they give no power and no gold.</p>`;
  h += '</div>';
  const near = D.near(st, facts, 3, on);
  if (near.length) h += `<h3>Within reach</h3>${near.map(d => deedRow(d, st, facts)).join('')}`;
  h += `<h3>All deeds</h3><p class="note">${n} of ${list.length} done.</p>`;
  for (const [k, name] of D.GROUPS) { const L = list.filter(d => d.group === k), dn = L.filter(d => st.d[d.id]).length; h += jrFold('deeds_' + k, name, `${dn} of ${L.length}`, L.map(d => deedRow(d, st, facts)).join('')); }
  return h;
}
for (const [k] of SF.DEEDS.GROUPS) JR.fold['deeds_' + k] = true;
/* the server is asked when the page is opened, so the counts on it are the latest */
const deedAsk = () => { if (deedOnline() && performance.now() - DEEDUI.asked > 1000) { DEEDUI.asked = performance.now(); owSend('deed', { op: 'view' }); } };
Object.assign(ACT, {
  dwear: d => { if (deedOnline()) return owSend('deed', { op: 'wear', title: d.t }); const no = SF.DEEDS.wear(deedState(), d.t, SF.CREATION.honourOf(P)); if (no) return log(no, '#ffb070'); snd('ui.page'); save(); renderPanel(); if (typeof renderEqWin === 'function') renderEqWin(); },
  deedpage: () => { openPanel('journal', 'deeds'); deedAsk(); snd('ui.page'); }
});
