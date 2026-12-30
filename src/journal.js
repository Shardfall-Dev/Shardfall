/* ================= The quest journal (src/journal.js, docs/design/MAP_AND_JOURNAL.md) =================
   The journal (L, or a tap on the errand line) answers one question first: what do I do next. So every tab opens with the same card:
   the tracked objective (questObjective, the one the HUD chip, the map and the guide arrow show, so they never disagree), whose
   work it is, how far and which way, the steps of that work with the current one marked, and a button to the map.
   Under it "All work" is sorted by what you can do about it, not by guild: in hand (ready to hand in first), on offer (the giver
   nearest to you first), not yet open (why), done. The last two are folded. Nothing here changes a quest, a reward or the save:
   it reads GUILDS, GQD and gq() as the old list did, and lists exactly the same work. */
const JR = { fold: { later: true, done: true, offer: true } };
/* metres and compass point from where you stand above ground to a place above ground */
function jrFar(x, y) { const a = surfaceOf(P.x, P.y), b = surfaceOf(x, y), m = Math.round(Math.hypot(b.x - a.x, b.y - a.y)); return { m, t: m <= 2 ? 'right here' : m + ' m ' + WM_DIRS[wmDir(b.x - a.x, b.y - a.y)] }; }
const jrGiver = d => { const n = gqNpc(d); return n && !n.gone && Number.isFinite(n.x) ? n : null; };
function journalNow() {
  const o = questObjective();
  if (!o) return '<div class="jnow none"><i class="jn-seal"></i><div class="jn-main"><p class="jn-line"><b>Tracked:</b> nothing. Pick a quest below and press Track, or go where you like.</p></div></div>' + leadCard();
  const g = o.teach ? null : guildObjective(), d = g && GQD[g.id], q = d && gq(g.id), go = wmGoal(), far = go && !(go.deep && surfaceOf(P.x, P.y).stair) ? jrFar(go.x, go.y) : null;   // both under the ground: the arrow knows the way, a distance above it says nothing
  const kick = o.teach ? 'A lesson' : d ? d.n : abHome() && o !== beaconObjective() ? 'Abeerdoom' : 'A Light for the Quay';
  const rdy = d && gqReady(g.id);
  let h = `<div class="jnow${rdy ? ' rdy' : ''}"><i class="jn-seal">${rdy ? '?' : '!'}</i><div class="jn-main"><p class="jn-k">${esc(kick)}</p><p class="jn-line"><b>Tracked:</b> ${esc(o.t)}</p>`;
  if (far) h += `<p class="jn-sub">${go.n ? esc(go.n) + ' · ' : ''}${far.t}</p>`;
  if (d && q.s === 'active') { const n = d.steps.length, cur = gqStep(g.id), pips = d.steps.map((_, i) => `<i class="${i < cur ? 'ok' : i === cur ? 'cur' : ''}"></i>`).join('');   // the card says where you are in the quest; its row under In hand has every step
    h += `<p class="jn-sub jn-prog"><span class="jn-pips">${pips}</span>${cur >= n ? `All ${n} step${n > 1 ? 's' : ''} done. Hand it in for ${esc(gqRewardText(d))}.` : `Step ${cur + 1} of ${n}`}</p>`; }
  else if (d && q.s === 'none') h += `<p class="jn-sub">Not taken yet: read the work there and decide. Reward: ${esc(gqRewardText(d))}.</p>`;
  return h + `<div class="jn-btns">${btn('map', 'Show on map', null, 'ac')}${o.teach ? btn('skteachstop', 'Stop tracking') : d ? btn('gqtrack', 'Stop tracking', { q: g.id }) : ''}</div></div></div>` + leadCard(true);
}
/* every listed piece of work with what can be done about it */
function jrWork() {
  const home = abHome(), gl = GUILDS.filter(G => !G.town || G.town === 'abeerdoom' || G.road).sort((a, b) => (home ? !!b.town - !!a.town : 0)), out = [], shut = [];
  for (const G of gl) {
    if (G.season && G.q.every(gqSeasonOff)) continue;   // Hearthwake: out of season and never taken, the inn's errands are not listed
    if (G.later) { shut.push(G); continue; }
    for (const id of G.q) { if (gqSeasonOff(id)) continue; const d = GQD[id], q = gq(id), n = jrGiver(d);
      const st = q.s === 'active' ? (gqReady(id) ? 'ready' : 'active') : q.s === 'done' ? 'done' : d.after && gq(d.after).s !== 'done' ? 'after' : gqShut(id) ? 'shut' : gqOnlineOnly(id) ? 'online' : !d.plain && sv(d.skill) < d.min ? 'skill' : 'offer';
      out.push({ id, d, q, G, st, far: n ? jrFar(n.x, n.y) : null, i: out.length }); } }
  /* the opening errands belong to no guild and nobody gives them: listed once they are yours, so the counts and "In hand" agree with the
     card above (new-player QA 2026-12-27, NPE-01) */
  for (const id of autoQuests()) { const q = gq(id), d = GQD[id]; if (q.s === 'none') continue;
    out.push({ id, d, q, G: { who: '' }, st: q.s === 'active' ? (gqReady(id) ? 'ready' : 'active') : gqOwed(id) ? 'ready' : 'done', far: null, i: out.length }); }
  return { all: out, shut };
}
/* creator recommendations (P.cx.recs, written once at creation from the chosen skills): they only suggest; nothing is accepted until the
   player speaks to the giver and presses Accept. Shown as the first rows of work, marked "suggested", until taken or hidden. */
const jrRecs = () => P.cx.recHide ? [] : (P.cx.recs || []).filter(r => GQD[r.q] && gq(r.q).s === 'none');
function gqRecHtml() {
  const rc = jrRecs(); if (!rc.length) return ''; const W = jrWork();
  return '<div class="sec">Suggested for you</div>' + rc.map(r => { const w = W.all.find(x => x.id === r.q); return w ? jrRow(w, r) : ''; }).join('') + `<div class="row jrl">${btn('gqrechide', 'Hide suggestions')}</div>`;
}
function jrRow(w, rec) {
  const { id, d, G, st, far } = w, tr = P.cx.track === id, who = esc(G.who.split(',')[0]);
  const tb = d.auto && st === 'ready' ? btn('gqauto', 'Claim', { q: id }, 'ac') : st === 'done' || st === 'after' || st === 'shut' || st === 'online' ? '' : btn('gqtrack', tr ? 'Tracking' : 'Track', { q: id }, tr ? 'ac' : '');
  const sug = rec || jrRecs().find(r => r.q === id);
  const tag = st === 'ready' ? `<span class="jq-tag rdy">${d.auto ? 'reward waiting' : 'ready to hand in'}</span>` : st === 'done' ? '<span class="jq-tag">complete</span>' : sug ? '<span class="jq-tag sug">suggested</span>' : '';
  const meta = st === 'after' ? 'after ' + esc(GQD[d.after].n) : st === 'shut' ? 'the road not taken' : st === 'online' ? 'online realm only' : st === 'skill' ? `needs ${SF.SKILL[d.skill].n} ${d.min} (you have ${sv(d.skill).toFixed(1)})`
    : st === 'done' ? '' : d.auto ? (st === 'ready' ? 'Make room in your pack, then claim it' : 'Paid by itself when it is done') : `${st === 'offer' ? 'Speak to ' : ''}${who}${G.where ? ' ' + esc(G.where) : ''}${far ? ' · ' + far.t : ''}`;
  let h = `<div class="jq ${st}${tr ? ' trk' : ''}"><div class="jq-h"><b>${esc(d.n)}</b>${tag}${tb}</div>`;
  if (meta) h += `<div class="jq-m">${rec && rec.skills.length ? 'You chose ' + esc(rec.skills.join(' and ')) + ': ' : ''}${meta}</div>`;
  if (st === 'offer' || st === 'skill') h += `<div class="jq-r">${d.plain || st === 'skill' ? '' : gqSkillText(d) + ' · '}Reward: ${esc(gqRewardText(d))}</div>${gqWarnText(id) ? `<div class="jq-r">${esc(gqWarnText(id))}</div>` : ''}`;
  if (w.q.s === 'active') h += stepList(id);
  if (st === 'done' && d.next) h += `<div class="jq-m">${esc(d.next)}</div>`;
  return h + '</div>';
}
const jrFold = (k, title, n, body) => `<button class="jfold${JR.fold[k] ? '' : ' open'}" data-a="jfold" data-k="${k}"><span>${title}</span><em>${n}</em></button><div class="jfb"${JR.fold[k] ? ' hidden' : ''}>${body}</div>`;
/* the counts under the card: the whole state of your work in one line */
function jrSum(W) { const c = s => W.all.filter(w => w.st === s).length, r = c('ready'), a = c('active'), o = c('offer'), dn = c('done');
  return `<div class="jsum">${r ? `<span class="rdy">${r} ready to hand in</span>` : ''}<span>${a + r} in hand</span><span>${o} on offer</span><span>${dn} done</span></div>`; }
function guildJournal() {
  const W = jrWork(), home = abHome(), by = s => W.all.filter(w => w.st === s), sug = jrRecs().map(r => r.q);
  const hand = by('ready').concat(by('active')), offer = by('offer').sort((a, b) => sug.includes(b.id) - sug.includes(a.id) || (a.far ? a.far.m : 1e9) - (b.far ? b.far.m : 1e9) || a.i - b.i), later = W.all.filter(w => ['after', 'skill', 'online', 'shut'].includes(w.st)), done = by('done');
  let h = jrSum(W);
  h += '<div class="sec">In hand</div>' + (hand.length ? hand.map(w => jrRow(w)).join('') : '<p class="note">Nothing taken yet. The work below is on offer: Track one, walk to its giver and read it.</p>');
  if (offer.length) { const first = offer.slice(0, 5), rest = offer.slice(5);
    h += `<div class="sec">On offer <span class="note">· nearest first</span></div>` + first.map(w => jrRow(w)).join('') + (rest.length ? jrFold('offer', 'More work on offer', rest.length, rest.map(w => jrRow(w)).join('')) : '') + (sug.length ? `<div class="row jrl">${btn('gqrechide', 'Hide suggestions')}</div>` : ''); }
  if (later.length || W.shut.length) h += jrFold('later', 'Not yet open to you', later.length + W.shut.length, later.map(w => jrRow(w)).join('') + W.shut.map(G => `<div class="jq after"><div class="jq-h"><b>${esc(G.n)}</b></div><div class="jq-m">This guild opens in a later build.</div></div>`).join(''));
  if (done.length) h += jrFold('done', 'Done', done.length, done.map(w => jrRow(w)).join(''));
  h += `<p class="note">${home ? 'Work is on offer in Abeerdoom, and four guilds work by the Saltmarsh Quay bank. Anyone may take any path, in any order, at any time.' : 'Four guilds work within a short walk of the Quay bank. Paths run in order; start any of them at any time.'}</p>`;
  if (P.cx.ledger) h += ledgerHtml();
  return h;
}
function capitalJournal() {
  const aud = ((P.cx || {}).abAud || {}).n > 0;
  let h = '<h3>Abeerdoom, the royal capital</h3><p class="note">Every newcomer to the capital presents themselves to the king first. After that the city sets you no errand: the realm is yours to make.</p>';
  h += `<ol class="steps"><li class="${aud ? 'ok' : 'cur'}">Present yourself at court: speak to Lord Scottish in the Great Hall, through the castle gate west of Crown Green</li></ol>`;
  if (aud) h += `<p>You have been received at court (it sits from nine bells to six, if you wish to return). What the king told you: “${esc(abKingWords(false, 'LT1').join(' '))}”</p><p>From here: take work in the city (see All work), learn a trade from the keepers, or leave by the east or west gate into the Crownlands to hunt.</p>`;
  h += gqRecHtml();
  h += `<div class="jbox"><b>Where the guard protects you</b><p>Protected: Abeerdoom’s streets, squares, castle and docks. The guard keeps the peace there, and if you fall you keep your belongings. Unguarded: the cemetery north of the city. Outside the walls and gates (the outskirts and the Crownlands) is full-loot wilderness: ${ghKeeps() || 'die there and everything you carry stays on your body.'} The place name beside your character’s name always says which you are in.</p></div>`;
  return h;
}
function quayJournal() {
  const s = Q().beacon, o = beaconObjective(), far = abHome() && s === 0;   // an Abeerdoom newcomer has not met the Quaywarden: the errand is on offer at Saltmarsh, not "now"
  const steps = ['Speak to Quaywarden Brann at Saltmarsh Quay', 'Take the wick up Lantern Road and light the Shore Beacon', 'Return to the Quaywarden'];
  return `<h3>A Light for the Quay</h3><p class="note">${QW_TEXT}</p><ol class="steps">${steps.map((t, i) => `<li class="${i < Math.min(s, 3) ? 'ok' : i === s && !far ? 'cur' : ''}">${t}</li>`).join('')}</ol>${far ? '<p class="note">An errand at Saltmarsh Quay, for when your travels take you there. Not started.</p>' : o ? `<p><b>Next step:</b> ${esc(o.t)}</p>` : '<p>Quest complete. The Brine Roads are open to you.</p>'}<div class="jbox"><b>Where the guard protects you</b><p>At Saltmarsh, protected ground is the Quay, Lantern Road, the beacon headland and Brine Road up to the gate. Beyond them is full-loot wilderness. ${ghKeeps()}</p></div>`;
}
function journalPanel() {
  const home = abHome(), def = home ? (P.cx && P.cx.track || autoQuests().some(id => gqReady(id) || gqOwed(id)) ? 'guilds' : 'capital') : (Object.keys(gqAll()).length || Q().beacon >= 3 ? 'guilds' : 'quay');
  const tab = PTAB && (PTAB !== 'capital' || home) ? PTAB : def;
  const tabs = `<div class="tabs">${home ? btn('jtab', 'Abeerdoom', { t: 'capital' }, tab === 'capital' ? 'ac' : '') : ''}${btn('jtab', 'All work', { t: 'guilds' }, tab === 'guilds' ? 'ac' : '')}${btn('jtab', 'A Light for the Quay', { t: 'quay' }, tab === 'quay' ? 'ac' : '')}${btn('jtab', 'Deeds', { t: 'deeds' }, tab === 'deeds' ? 'ac' : '')}</div>` + (tab === 'deeds' ? '' : journalNow());
  return ['Journal', tabs + (tab === 'capital' ? capitalJournal() : tab === 'guilds' ? guildJournal() : tab === 'deeds' ? deedsJournal() : quayJournal())];
}
ACT.jfold = d => { JR.fold[d.k] = !JR.fold[d.k]; renderPanel(); };
