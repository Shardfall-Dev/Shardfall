/* Shardfall notice board and escort panels (UOR-9b, UOR-1d; docs/design/BOARDS_AND_ESCORTS.md). The rules are src/boards.js
   (SF.BOARD, SF.ESCORT). The bank panel gets a "Notice board" section; its button opens one side panel with the travellers who ask
   for an escort, the journey you are on, the notices pinned there and a small form to pin your own.
   Offline the board is yours alone (kept in the save's cx bag) and the traveller is a townsperson-looking body that follows your trail;
   online src/online.js intercepts the same buttons (owBoardAct) and sends board / counter { op: 'escort' } messages, so the server
   decides every notice and every fee. Both are ordinary side panels: the HUD stays, WASD still walks while no field is focused. */
const BDS = { off: null, offFor: null, v: null, at: 0, comp: { title: '', text: '' }, wrapped: false, esc: null, rest: 0, msg: '' };
/* the board of the banker you are talking to (null: not a banker with a town) */
function bdTown(n) { return n ? SF.BOARD.townOf({ role: n.role, town: n.town, name: n.name }) : null; }
const bdOnline = () => typeof ONW !== 'undefined' && !!ONW && !!ONW.boardOn;
function bdOffState() { if (BDS.offFor !== P) { BDS.offFor = P; BDS.off = SF.BOARD.load(P.cx && P.cx.board); } return BDS.off; }
function bdOffSave() { P.cx = P.cx || {}; P.cx.board = SF.BOARD.pack(BDS.off); save(); }
/* the view the panel draws: online what the server last sent; offline worked out here from the same rules */
function bdModel() {
  if (bdOnline()) return BDS.v;
  const n = P.talkTo, town = bdTown(n); if (!town) return null; const E = SF.ESCORT, now = Date.now(), st = bdOffState(), J = BDS.esc;
  return { town, townName: SF.BOARD.NAMES[town], posts: SF.BOARD.view(st, town, now, 'you'), msg: BDS.msg,
    trips: E.TOWNS[town] ? E.offers(town, now).map(o => ({ id: o.id, kind: o.kind, name: o.name, to: o.to, toName: E.TOWNS[o.to].n, pay: o.pay, secs: o.secs, isle: !!E.TOWNS[o.to].isle || !!E.TOWNS[town].isle })) : [],
    rest: Math.max(0, Math.ceil((BDS.rest - now) / 1000)),
    esc: J ? { name: J.st.name, kind: J.st.kind, to: J.st.to, toName: E.TOWNS[J.st.to].n, pay: E.fee(J.st), nerve: J.st.nerve, hp: J.st.hp, max: J.st.max, left: Math.max(0, Math.round((J.st.deadline - now) / 1000)) } : null };
}
const bdLeft = ms => { const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000); return d >= 1 ? d + ' day' + (d === 1 ? '' : 's') : h >= 1 ? h + ' h' : 'under an hour'; };
function bdPanel() {
  const n = P.talkTo; if (!bdOnline() && (!n || n.gone || dist(n, P) > 4.5)) return null;
  const M = bdModel(); if (!M) return null; const E = SF.ESCORT, B = SF.BOARD; let h = '';
  if (M.msg) h += `<p class="note" style="color:#ffe08a">${esc(M.msg)}</p>`;
  if (M.esc) {
    const x = M.esc, k = E.KINDS[x.kind];
    h += `<div class="sec">Your traveller</div><div class="row"><span class="nm"><b>${esc(x.name)}</b>, ${esc(k ? k.n : 'traveller')}, bound for ${esc(x.toName)}<br><small>Fee ${x.pay} gold · nerve ${'♥'.repeat(Math.max(0, x.nerve))}${'♡'.repeat(Math.max(0, E.NERVE - x.nerve))}${x.max ? ' · health ' + Math.max(0, Math.round(x.hp)) + '/' + x.max : ''} · ${Math.max(0, Math.round(x.left / 60))} min left</small></span>${btn('bdclaim', 'Claim the fee', {}, 'ac')}${btn('bddrop', 'Send them away', {})}</div>`;
    h += `<p class="note">They follow your steps. Keep them close and out of harm's way; claim the fee at the bank in ${esc(x.toName)} with ${esc(x.name.split(' ')[0])} beside you.</p>`;
  } else if (M.trips && M.trips.length) {
    h += '<div class="sec">Travellers wanting an escort</div>' + (M.rest > 0 ? `<p class="note">The clerks have no one for you just now. Try again in ${Math.ceil(M.rest / 60)} min.</p>` : '');
    for (const t of M.trips) { const k = E.KINDS[t.kind]; h += `<div class="row"><span class="nm"><b>${esc(t.name)}</b>, ${esc(k ? k.n : 'traveller')}<br><small>to ${esc(t.toName)} · ${t.pay} gold · ${Math.round(t.secs / 60)} min allowed${t.isle ? ' · over the water' : ''}</small></span>${M.rest > 0 ? '' : btn('bdtake', 'Escort', { o: t.id }, 'ac')}</div>`; }
    h += '<p class="note">One at a time. A traveller follows you on foot, loses nerve when anything hostile comes near, and can be cut down by beasts and brigands on the road. Brackenwold and Moonglen lie over water: the ferry and the boat carry them along with you. They give up if you outrun them or take too long.</p>';
  }
  h += `<div class="sec">Notices at ${esc(M.townName)} (${M.posts.length})</div>`;
  if (!M.posts.length) h += '<p class="note">Nothing is pinned here yet.</p>';
  for (const p of M.posts) h += `<div class="row" style="align-items:flex-start"><span class="nm"><b>${esc(p.title)}</b><br><small>${esc(p.by)} · ${bdLeft(p.left)} left</small><div style="white-space:pre-wrap;margin-top:.2em">${esc(p.body)}</div></span>${p.mine ? btn('bdrm', 'Take down', { id: p.id }) : ''}</div>`;
  h += `<div class="sec">Pin a notice</div><div class="row"><span class="nm">Title <input id="bdtitle" type="text" maxlength="${B.TITLE}" value="${esc(BDS.comp.title)}" style="width:14em" aria-label="Notice title" autocomplete="off"></span></div>`
    + `<textarea id="bdtext" rows="4" maxlength="${B.BODY}" style="width:100%;box-sizing:border-box" aria-label="Notice text" autocomplete="off" placeholder="A few words: ${B.BODY} characters, ${B.LINES} lines.">${esc(BDS.comp.text)}</textarea>`
    + `<div class="acts">${btn('bdpin', 'Pin it', {}, 'ac')}</div><p class="note">Notices stay ${B.DAYS} days. You may keep ${B.PER_WHO} on a board, one a minute, and take your own down. There is no chat: this is the one place for a longer word.</p>`;
  return ['Notice board · ' + M.townName, h];
}
const bdVals = () => { const a = document.getElementById('bdtitle'), b = document.getElementById('bdtext'); if (a) BDS.comp.title = a.value; if (b) BDS.comp.text = b.value; return { title: BDS.comp.title, text: BDS.comp.text }; };
const bdFail = r => log(r, '#ffb070');

/* ---------------- offline: your own board, and a traveller who follows you ---------------- */
function bdOffOpen() { BDS.msg = ''; openPanel('board'); }
function bdOffPin() {
  const n = P.talkTo, town = bdTown(n), v = bdVals(); if (!town) return;
  const r = SF.BOARD.post(bdOffState(), { town, title: v.title, body: v.text, by: P.name, who: 'you', now: Date.now() });
  if (!r.ok) { BDS.msg = r.reason; return renderPanel(true); }
  questEvent({ type: 'board', op: 'pin' });   // batch 5: Word on the Board
  BDS.comp = { title: '', text: '' }; BDS.msg = 'Your notice is pinned. It stays up ' + SF.BOARD.DAYS + ' days.'; snd('ui.page'); bdOffSave(); renderPanel(true);
}
function bdOffRemove(id) { const r = SF.BOARD.remove(bdOffState(), +id, 'you', false); BDS.msg = r.ok ? 'The notice is taken down.' : r.reason; if (r.ok) bdOffSave(); renderPanel(true); }
function bdOffTake(offerId) {
  const n = P.talkTo, town = bdTown(n), E = SF.ESCORT, now = Date.now(); if (!town || !E.TOWNS[town]) return;
  const why = E.takeRefusal(BDS.esc && BDS.esc.st, now, town, offerId, BDS.rest); if (why) { BDS.msg = why; return renderPanel(true); }
  const o = E.offer(offerId, now), st = E.start(o, now), K = E.KINDS[o.kind];
  const e = addEnt({ kind: 'npc', role: 'resident', name: st.name + ', ' + K.n, town: st.from, x: P.x + 1.2, y: P.y + 1.2, sect: 0, escort: true, home: { x: P.x, y: P.y }, hp: st.hp, max: st.max,
    life: { prof: 'traveller', town: st.from, doing: 'walk', goal: { act: 'walk' }, needs: SIM.newNeeds(), mem: SIM.newMemory(2), mind: {}, thinkAt: 0 } });
  npcArm(e); e.max = st.max; e.hp = st.hp;   // a townsperson that creatures may go for (npcUp / ecoTargetable); damageNpc hands every blow to bdHurt
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + .7, px = P.x + Math.cos(a) * 1.4, py = P.y + Math.sin(a) * 1.4; if (canStand(e, px, py)) { e.x = px; e.y = py; break; } }   // beside you, on free ground
  BDS.esc = { st, e, trail: [], last: [P.x, P.y], stuck: 0, far: 0, sec: 0 }; say(e, K.say, 4); questEvent({ type: 'escort', op: 'take' });   // batch 5: Safe Passage
  BDS.msg = `${st.name} will pay ${o.pay} gold at the bank in ${E.TOWNS[o.to].n} if you bring them safely. Walk on; they follow.`; snd('ui.page'); renderPanel(true);
}
function bdOffClaim() {
  const J = BDS.esc, n = P.talkTo, town = bdTown(n), E = SF.ESCORT; if (!town) return;
  const near = !!J && dist(J.e, P) <= E.NEAR, why = E.claimRefusal(J && J.st, Date.now(), town, near); if (why) { BDS.msg = why; return renderPanel(true); }
  const fee = E.fee(J.st), r = SF.addItem(P.pack, SF.newItem('gold', fee), cap()); if (!r.ok) { BDS.msg = 'Your pack is too full to take the fee. Make room.'; return renderPanel(true); }
  const nm = J.st.name; say(J.e, E.LINES.thanks, 3); bdOffEnd('claimed'); questEvent({ type: 'escort', op: 'done' }); BDS.msg = `${nm} is safely in ${E.TOWNS[town].n}. The clerk counts out ${fee} gold.`; snd('loot.coin'); log(`Escort fee: +${fee} gold.`, '#ffe08a'); save(); renderPanel(true);
}
function bdOffDrop() { const J = BDS.esc; if (!J) return; const nm = J.st.name; bdOffEnd('dropped'); BDS.msg = `You send ${nm} on their own way.`; renderPanel(true); }
/* end the journey: the traveller walks off and is gone a few seconds later. why: claimed | dropped | late | nerve | lost */
function bdOffEnd(why) {
  const J = BDS.esc; if (!J) return; BDS.esc = null; const E = SF.ESCORT;
  BDS.rest = E.rest(why) ? Date.now() + E.rest(why) : 0; if (P.cx) delete P.cx.escort;
  if (why === 'slain') J.e.downed = true; setTimeout(() => { if (!J.e.gone) rmEnt(J.e); }, why === 'slain' ? 4000 : 1500); J.e.speed = 0;
  if (why !== 'claimed' && why !== 'dropped') log(`${J.st.name} ${E.END[why] || 'has gone.'}`, '#ffb070');
}
/* the traveller walks the trail you left (a point every 0.8 m), a little under your walking pace, faster when it has fallen well behind */
function bdTick(dt) {
  if (!BDS.esc) bdResume();
  const J = BDS.esc; if (!J) return; const e = J.e, E = SF.ESCORT;
  if (e.gone || !P || ONW) return bdOffEnd('lost');
  if (Math.hypot(P.x - J.last[0], P.y - J.last[1]) >= .8) { J.trail.push([P.x, P.y]); J.last = [P.x, P.y]; if (J.trail.length > 64) J.trail.splice(0, J.trail.length - 64); }
  const away = Math.hypot(P.x - e.x, P.y - e.y); let moved = 0;
  if (!(away <= 2 && J.trail.length < 3)) {
    let step = SF.WALK * E.SPEED * MOVE_SCALE * dt * (away > 6 ? 1.35 : 1);
    while (step > 1e-6) {
      const t = J.trail.length ? J.trail[0] : [P.x, P.y], dx = t[0] - e.x, dy = t[1] - e.y, l = Math.hypot(dx, dy);
      if (l < .3) { if (J.trail.length) { J.trail.shift(); continue; } break; }
      if (!J.trail.length && l <= 2) break;
      const s = Math.min(step, l), m = moveBy(e, dx / l * s, dy / l * s); updateFacing(e, dx, dy); moved += m; step -= s; if (m < s * .3) { J.stuck++; break; }
    }
    if (moved > 0) J.stuck = 0;
    if (J.stuck >= 40) { const k = J.trail.find(p => Math.hypot(p[0] - e.x, p[1] - e.y) > .5) || [P.x, P.y]; e.x = k[0]; e.y = k[1]; J.stuck = 0; moved = 1; }
  }
  e.speed = moved > 0 ? moved / dt : 0; e.life.doing = 'walk';
  if ((J.sec += dt) < 1) return; J.sec = 0; P.cx = P.cx || {}; P.cx.escort = SF.ESCORT.park(J.st, Date.now());   // kept with the save: a reload brings the traveller back
  if (P.ghost) { say(e, E.LINES.bolt, 3); return bdOffEnd('lost'); }
  J.far = away > E.LOST ? J.far + 1 : 0; const now = Date.now();
  const threat = ents.some(m => m.kind === 'mon' && !m.gone && !m.dead && m.hp > 0 && !m.quest && !m.practice && ['hostile', 'territorial'].includes(ecoP(m.type).temper) && Math.hypot(m.x - e.x, m.y - e.y) <= E.NERVE_R);
  const r = E.tick(J.st, now, threat, J.far);
  if (r.line) { say(e, r.line, 3); log(`${J.st.name} is frightened (nerve ${J.st.nerve} of ${E.NERVE}). The fee shrinks.`, '#ffb070'); if (PANEL === 'board') renderPanel(true); }
  if (r.end) { say(e, r.end === 'late' ? E.LINES.late : E.LINES.bolt, 3); bdOffEnd(r.end); }
}

/* a blow from a beast or a brigand lands on the traveller (npcfight.js damageNpc): health down, a cry now and then, gone at none (the escort
   fails; no rest to wait out). Nobody else can hurt them: the law and the guards never hear of it. */
function bdHurt(e, amt, src) {
  const J = BDS.esc; if (!J || J.e !== e || !(amt > 0) || e.downed) return; const E = SF.ESCORT;
  const r = E.hurt(J.st, amt); e.hp = J.st.hp; e.lastHit = GT; e.lastCombat = GT; floater(e.x, e.y, '-' + Math.round(amt), '#ff8a6a'); hitSound(e, 'phys', src, null, e.hp <= 0);
  if (PANEL === 'board') renderPanel(true);
  if (r.end) { say(e, E.LINES.slain, 3); log(`${J.st.name} ${E.END.slain}`, '#ffb070'); bdOffEnd('slain'); return; }
  if (GT > (e.helpAt || 0)) { e.helpAt = GT + 6; say(e, 'Help! Help me!', 2); }
}
/* the journey kept in the save (P.cx.escort, written each second while it runs): within ten minutes a reloaded page has the traveller back beside you */
function bdResume() {
  if (BDS.resumedFor === P || !P || !P.cx || ONW) return; BDS.resumedFor = P; const E = SF.ESCORT, row = P.cx.escort; if (!row) return;
  const st = E.resume(row, Date.now()); delete P.cx.escort; if (!st || P.ghost) return; const K = E.KINDS[st.kind];
  const e = addEnt({ kind: 'npc', role: 'resident', name: st.name + ', ' + K.n, town: st.from, x: P.x + 1.2, y: P.y + 1.2, sect: 0, escort: true, home: { x: P.x, y: P.y }, hp: st.hp, max: st.max,
    life: { prof: 'traveller', town: st.from, doing: 'walk', goal: { act: 'walk' }, needs: SIM.newNeeds(), mem: SIM.newMemory(2), mind: {}, thinkAt: 0 } });
  npcArm(e); e.max = st.max; e.hp = st.hp;   // a townsperson that creatures may go for (npcUp / ecoTargetable); damageNpc hands every blow to bdHurt
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + .7, px = P.x + Math.cos(a) * 1.4, py = P.y + Math.sin(a) * 1.4; if (canStand(e, px, py)) { e.x = px; e.y = py; break; } }
  BDS.esc = { st, e, trail: [], last: [P.x, P.y], stuck: 0, far: 0, sec: 0 }; say(e, E.LINES.back, 3); log(`${st.name} is waiting for you, bound for ${E.TOWNS[st.to].n}.`, '#ffe08a');
}
/* a ferry or a boat carried you (anniabreen.js annTravel): the traveller sails with you, the old trail forgotten */
function bdCarry() {
  const J = BDS.esc; if (!J || J.e.gone || J.e.downed) return; let ok = false;
  for (let k = 0; k < 8 && !ok; k++) { const a = k / 8 * Math.PI * 2 + .7, px = P.x + Math.cos(a) * 1.4, py = P.y + Math.sin(a) * 1.4; if (canStand(J.e, px, py)) { J.e.x = px; J.e.y = py; ok = true; } }
  if (!ok) { J.e.x = P.x; J.e.y = P.y; } J.trail = []; J.last = [P.x, P.y]; J.stuck = 0; J.far = 0;
}
function bdBankSection() {
  if (typeof ONW !== 'undefined' && ONW && !ONW.boardOn) return '';   // an online server without boards
  const n = P.talkTo, town = bdTown(n); if (!town || (bdOnline() ? false : !npcAvail(n))) return '';
  const E = SF.ESCORT, trips = !bdOnline() && E.TOWNS[town] ? E.offers(town, Date.now()).length : 0, J = bdOnline() ? false : !!BDS.esc;
  return `<div class="sec">Notice board</div><p class="note">The bank keeps the town's notices${E.TOWNS[town] ? ' and tells of travellers wanting an escort' : ''}.${trips && !J ? ' ' + trips + ' ask for one today.' : ''} ${btn('bdopen', 'Read the board', {})}</p>`;
}
function boardsUi() {
  if (BDS.wrapped) return; BDS.wrapped = true; if (window.__SF) Object.assign(window.__SF, { BDS, bdTown, bdHurt, bdCarry });   // for tests/magery-smoke/boards.js
  const bankP = PANELS.bank; PANELS.bank = () => { const r = bankP(); if (!r) return r; return [r[0], r[1] + bdBankSection(), ...r.slice(2)]; };
  PANELS.board = bdPanel;
  Object.assign(ACT, { bdopen: bdOffOpen, bdpin: bdOffPin, bdrm: d => bdOffRemove(d.id), bdtake: d => bdOffTake(d.o), bdclaim: bdOffClaim, bddrop: bdOffDrop });
}
