/* Shardfall notice board and escort panels (UOR-9b, UOR-1d; docs/design/BOARDS_AND_ESCORTS.md). The rules are src/boards.js
   (SF.BOARD, SF.ESCORT). The bank panel gets a "Notice board" section; its button opens one side panel with the travellers who ask
   for an escort, the journey you are on, the notices pinned there and a small form to pin your own.
   Offline the board is yours alone (kept in the save's cx bag) and the traveller is a townsperson-looking body that follows your trail;
   online src/online.js intercepts the same buttons (owBoardAct) and sends board / counter { op: 'escort' } messages, so the server
   decides every notice and every fee. Both are ordinary side panels: the HUD stays, WASD still walks while no field is focused. */
const BDS = { off: null, offFor: null, v: null, to: null, at: 0, comp: { title: '', text: '' }, wrapped: false, esc: null, rest: 0, msg: '', ck: 'deliver', cf: { reward: '', item: 'ore', qty: '', to: '', mon: 'orc', n: '', target: '', note: '' } };   // SBX-4: ck, the kind of contract being written; cf, its fields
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
    rest: Math.max(0, Math.ceil((BDS.rest - now) / 1000)), contracts: bdTfView(town, now), owed: null, offline: true,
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
    h += `<p class="note">They follow your steps. Keep them close and out of harm's way; claim the fee at the bank in ${esc(x.toName)} with ${esc(x.name)} beside you.</p>`;
  } else if (M.trips && M.trips.length) {
    h += '<div class="sec">Travellers wanting an escort</div>' + (M.rest > 0 ? `<p class="note">The clerks have no one for you just now. Try again in ${Math.ceil(M.rest / 60)} min.</p>` : '');
    for (const t of M.trips) { const k = E.KINDS[t.kind]; h += `<div class="row"><span class="nm"><b>${esc(t.name)}</b>, ${esc(k ? k.n : 'traveller')}<br><small>to ${esc(t.toName)} · ${t.pay} gold · ${Math.round(t.secs / 60)} min allowed${t.isle ? ' · over the water' : ''}</small></span>${M.rest > 0 ? '' : btn('bdtake', 'Escort', { o: t.id }, 'ac')}</div>`; }
    h += '<p class="note">One at a time. A traveller follows you on foot, loses nerve when anything hostile comes near, and can be cut down by beasts and brigands on the road. Brackenwold and Moonglen lie over water: the ferry and the boat carry them along with you, a moongate does not. They give up if you outrun them or take too long.</p>';
  }
  if (M.contracts) h += bdContracts(M);   // SBX-4
  h += `<div class="sec">Notices at ${esc(M.townName)} (${M.posts.length})</div>`;
  if (!M.posts.length) h += '<p class="note">Nothing is pinned here yet.</p>';
  for (const p of M.posts) h += `<div class="row" style="align-items:flex-start"><span class="nm"><b>${esc(p.title)}</b><br><small>${esc(p.by)} · ${bdLeft(p.left)} left</small><div style="white-space:pre-wrap;margin-top:.2em">${esc(p.body)}</div></span>${p.mine ? btn('bdrm', 'Take down', { id: p.id }) : ''}</div>`;
  h += `<div class="sec">Pin a notice</div><div class="row"><span class="nm">Title <input id="bdtitle" type="text" maxlength="${B.TITLE}" value="${esc(BDS.comp.title)}" style="width:14em" aria-label="Notice title" autocomplete="off"></span></div>`
    + `<textarea id="bdtext" rows="4" maxlength="${B.BODY}" style="width:100%;box-sizing:border-box" aria-label="Notice text" autocomplete="off" placeholder="A few words: ${B.BODY} characters, ${B.LINES} lines.">${esc(BDS.comp.text)}</textarea>`
    + `<div class="acts">${btn('bdpin', 'Pin it', {}, 'ac')}</div><p class="note">Notices stay ${B.DAYS} days. You may keep ${B.PER_WHO} on a board, one a minute, and take your own down. There is no chat: this is the one place for a longer word.</p>`;
  return ['Notice board · ' + M.townName, h];
}
/* ---------------- SBX-4: contracts and bounties (SF.CONTRACT; docs/design/CONTRACTS.md) ---------------- */
const bdGold = n => Number(n || 0).toLocaleString('en-GB');
const bdOpts = (list, cur) => list.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`).join('');
let BD_GOODS = null;   // the items a delivery may ask for, by name (worked out once)
function bdGoods() { if (!BD_GOODS) BD_GOODS = Object.keys(SF.ITEMS).filter(id => !SF.CONTRACT.goodRefusal(id)).map(id => [id, SF.ITEMS[id].n || id]).sort((a, b) => a[1].localeCompare(b[1])); return BD_GOODS; }
function bdContracts(M) {
  const C = SF.CONTRACT, B = SF.BOARD; let h = '<div class="sec">Contracts and bounties</div>';
  if (M.closed) return h + '<p class="note">The clerk has closed the contracts book for now.</p>';
  if (M.owed && M.owed.n) h += `<div class="row"><span class="nm">The bank keeps ${M.owed.gold ? bdGold(M.owed.gold) + ' gold' : ''}${M.owed.gold && M.owed.goods ? ' and ' : ''}${M.owed.goods ? M.owed.goods + ' lot' + (M.owed.goods === 1 ? '' : 's') + ' of goods' : ''} for you.</span>${btn('ctcollect', 'Collect', {}, 'ac')}</div>`;
  if (!M.contracts.length) h += `<p class="note">${M.offline ? 'The townsfolk have no work posted today.' : 'No contracts here. Post one below: the clerk holds the reward until the job is done.'}</p>`;
  for (const c of M.contracts) {
    const acts = [];
    if (c.mine && !M.offline) acts.push(btn('ctcancel', 'Take down', { id: c.id }));
    else if (c.kind === 'deliver' && c.to === M.town) acts.push(btn('ctdeliver', 'Hand over', { id: c.id }, 'ac'));
    else if (c.kind === 'hunt' && c.town === M.town) acts.push(c.got === undefined ? btn('cttake', 'Take up', { id: c.id }, 'ac') : c.got >= c.n ? btn('ctclaim', 'Claim', { id: c.id }, 'ac') : btn('ctdrop', 'Drop', { id: c.id }));
    const where = c.kind === 'hunt' ? (c.got !== undefined ? ` · ${c.got} of ${c.n} slain` : '') + (c.town !== M.town ? ' · at ' + esc(B.NAMES[c.town]) : '') : c.kind === 'deliver' && c.town !== M.town ? ' · posted in ' + esc(B.NAMES[c.town]) : '';
    h += `<div class="row" style="align-items:flex-start"><span class="nm"><b>${esc(c.title)}</b><br><small>${bdGold(c.reward)} gold · ${esc(c.by)} · ${bdLeft(c.left)} left${where}</small>${c.note ? `<div style="margin-top:.2em"><i>${esc(c.note)}</i></div>` : ''}</span>${acts.join('')}</div>`;
  }
  if (M.offline) return h + '<p class="note">On a shard, players post their own deliveries, hunts and bounties on murderers here, with the reward held by the clerk.</p>';
  const F = BDS.cf, k = BDS.ck, reward = Math.max(0, Math.floor(+F.reward || 0));
  h += `<div class="sec">Post a contract</div><div class="acts">${['deliver', 'hunt', 'bounty'].map(x => btn('ctkind', x === 'deliver' ? 'Delivery' : x === 'hunt' ? 'Hunt' : 'Bounty', { k: x }, x === k ? 'ac' : '')).join('')}</div>`;
  if (k === 'deliver') h += `<div class="row"><span class="nm">Wanted <input id="ctqty" type="number" min="1" max="${C.QTY_MAX}" value="${esc(F.qty)}" style="width:4.5em" aria-label="How many" inputmode="numeric"> <select id="ctitem" aria-label="Item">${bdOpts(bdGoods(), F.item)}</select><br>to the bank in <select id="ctto" aria-label="Town">${bdOpts(B.TOWNS.map(t => [t, B.NAMES[t]]), F.to || M.town)}</select></span></div>`;
  else if (k === 'hunt') h += `<div class="row"><span class="nm">Slay <input id="ctn" type="number" min="1" max="${C.HUNT_MAX}" value="${esc(F.n)}" style="width:4em" aria-label="How many" inputmode="numeric"> <select id="ctmon" aria-label="Creature">${bdOpts(C.HUNT_IDS.map(m => [m, C.HUNT[m]]), F.mon)}</select><br><small>Taken up and claimed at this board.</small></span></div>`;
  else h += `<div class="row"><span class="nm">On the head of <input id="cttarget" type="text" maxlength="40" value="${esc(F.target)}" style="width:12em" aria-label="Murderer's name" autocomplete="off"><br><small>Only a red (a murderer) walking the realm now. Paid to whoever brings them down.</small></span></div>`;
  h += `<div class="row"><span class="nm">Reward <input id="ctreward" type="number" min="${k === 'bounty' ? C.BOUNTY_MIN : C.REWARD_MIN}" max="${C.REWARD_MAX}" value="${esc(F.reward)}" style="width:7em" aria-label="Reward in gold" inputmode="numeric"> gold${reward ? ` <small>(+ fee ${C.fee(reward)})</small>` : ''}<br>Note <input id="ctnote" type="text" maxlength="${C.NOTE}" value="${esc(F.note)}" style="width:14em" aria-label="A short note" autocomplete="off"></span></div>`;
  h += `<div class="acts">${btn('ctpost', 'Post it', {}, 'ac')}</div><p class="note">The reward and a ${Math.round(C.FEE_PCT * 100)} % fee (at least ${C.FEE_MIN}) leave your bank, then your pack. The clerk pays the reward only to whoever does the job. Take it down unfilled and the reward comes back; the fee does not. After ${C.DAYS} days it lapses and the reward waits for you here.</p>`;
  return h;
}
/* the contract form as typed (kept across redraws) */
function ctVals() {
  const g = id => document.getElementById(id), F = BDS.cf;
  for (const [id, k] of [['ctreward', 'reward'], ['ctitem', 'item'], ['ctqty', 'qty'], ['ctto', 'to'], ['ctmon', 'mon'], ['ctn', 'n'], ['cttarget', 'target'], ['ctnote', 'note']]) { const e = g(id); if (e) F[k] = e.value; }
  const o = { kind: BDS.ck, reward: Math.floor(+F.reward || 0), note: String(F.note || '').slice(0, 200) };
  if (BDS.ck === 'deliver') Object.assign(o, { item: F.item, qty: Math.floor(+F.qty || 0), to: F.to || (BDS.v && BDS.v.town) || '' });
  else if (BDS.ck === 'hunt') Object.assign(o, { mon: F.mon, n: Math.floor(+F.n || 0) });
  else o.target = String(F.target || '').trim().slice(0, 40);
  return o;
}
function ctKind(k) { ctVals(); if (['deliver', 'hunt', 'bounty'].includes(k)) BDS.ck = k; renderPanel(true); }
/* offline: the townsfolk's work (SF.CONTRACT.townsfolk), what you took and did kept in P.cx.ctr */
function bdTfState() { P.cx = P.cx || {}; const s = P.cx.ctr && typeof P.cx.ctr === 'object' ? P.cx.ctr : (P.cx.ctr = { done: {}, taken: {} }); s.done = s.done || {}; s.taken = s.taken || {}; return s; }
function bdTfView(town, now) {
  const C = SF.CONTRACT, st = bdTfState(), day = Math.floor(now / 86400000);
  for (const m of [st.done, st.taken]) for (const id of Object.keys(m)) { const d = +String(id).split('.')[2]; if (!(d >= (m === st.taken ? day : day - 1))) delete m[id]; }   // yesterday's are gone: a hunt left from it was on no board to claim or drop, and held one of the three places all day
  return C.townsfolk(town, now).filter(c => !st.done[c.id]).map(c => C.view(c, now, null, st.taken[c.id]));
}
function bdTfAct(a, id) {
  const n = P.talkTo, town = bdTown(n), C = SF.CONTRACT, now = Date.now(); if (!town) return;
  const c = C.townsfolk(town, now).find(x => x.id === id), st = bdTfState(); if (!c || st.done[id]) { BDS.msg = 'That job is gone from the board.'; return renderPanel(true); }
  if (a === 'cttake') { if (Object.keys(st.taken).length >= C.TAKEN_MAX) BDS.msg = `You have ${C.TAKEN_MAX} hunts taken up already. Drop one first.`; else { st.taken[id] = 0; BDS.msg = `You take up the hunt: ${c.n} ${C.HUNT[c.mon]}. From now on each one you bring down counts, by weapon, by spell or by a pet beside you.`; } save(); return renderPanel(true); }
  if (a === 'ctdrop') { delete st.taken[id]; BDS.msg = 'You drop the hunt.'; save(); return renderPanel(true); }
  if (a === 'ctclaim') { const got = st.taken[id]; if (got === undefined) BDS.msg = 'You have not taken up that hunt.'; else if (got < c.n) BDS.msg = `You have ${got} of ${c.n} ${C.HUNT[c.mon]}.`; else return bdTfPay(c, st, () => delete st.taken[id]); return renderPanel(true); }
  if (a === 'ctdeliver') {
    const have = C.countIn(P.pack.items, c.item); if (have < c.qty) { BDS.msg = `You have ${have} of the ${c.qty} wanted in your backpack.`; return renderPanel(true); }
    return bdTfPay(c, st, () => SF.removeQty(P.pack, c.item, c.qty));
  }
}
function bdTfPay(c, st, take) {
  take(); const paid = SF.EQ.payFound(P, c.reward);   // QA 12-17 F3: never past the carrying limit, the overflow goes to the bank
  st.done[c.id] = 1; BDS.msg = `${c.by} is grateful. The clerk counts out ${bdGold(c.reward)} gold.${paid.bank ? ' ' + SF.EQ.payNote(paid) : ''}`; snd('loot.coin'); log(`Contract: +${c.reward} gold.`, '#ffe08a'); save(); renderPanel(true);
}
/* a creature you killed counts for the hunts you took up (game.js questEvent 'kill') */
function bdTfKill(mon) {
  if (typeof ONW !== 'undefined' && ONW) return; const st = P && P.cx && P.cx.ctr; if (!st || !st.taken) return; const C = SF.CONTRACT;
  for (const id of Object.keys(st.taken)) { const p = id.split('.'), c = C.townsfolk(p[1], +p[2] * 86400000).find(x => x.id === id); if (!c || c.exp <= Date.now() || !C.huntCounts(c, mon) || st.taken[id] >= c.n) continue; st.taken[id]++; log(`Hunt for ${c.by}: ${st.taken[id]} of ${c.n} ${C.HUNT[c.mon]}.${st.taken[id] >= c.n ? ' Claim it at the bank in ' + SF.BOARD.NAMES[c.town] + '.' : ''}`, '#ffe08a'); }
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
  const fee = E.fee(J.st), paid = SF.EQ.payFound(P, fee);   // QA 12-17 F3: never past the carrying limit, the overflow goes to the bank
  const nm = J.st.name; say(J.e, E.LINES.thanks, 3); bdOffEnd('claimed'); questEvent({ type: 'escort', op: 'done' }); BDS.msg = `${nm} is safely in ${E.TOWNS[town].n}. The clerk counts out ${fee} gold.${paid.bank ? ' ' + SF.EQ.payNote(paid) : ''}`; snd('loot.coin'); log(`Escort fee: +${fee} gold.`, '#ffe08a'); save(); renderPanel(true);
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
      const s = Math.min(step, l), m = walkBy(e, dx / l * s, dy / l * s); updateFacing(e, dx, dy); moved += m; step -= s; if (m < s * .3) { J.stuck++; break; }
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
  if (BDS.wrapped) return; BDS.wrapped = true; if (window.__SF) Object.assign(window.__SF, { BDS, bdTown, bdHurt, bdCarry, bdTfKill, bdTfState, bdContracts });   // for tests/magery-smoke/boards.js
  const bankP = PANELS.bank; PANELS.bank = () => { const r = bankP(); if (!r) return r; return [r[0], r[1] + bdBankSection(), ...r.slice(2)]; };
  PANELS.board = bdPanel;
  Object.assign(ACT, { bdopen: bdOffOpen, bdpin: bdOffPin, bdrm: d => bdOffRemove(d.id), bdtake: d => bdOffTake(d.o), bdclaim: bdOffClaim, bddrop: bdOffDrop,
    ctkind: d => ctKind(d.k), cttake: d => bdTfAct('cttake', d.id), ctdrop: d => bdTfAct('ctdrop', d.id), ctclaim: d => bdTfAct('ctclaim', d.id), ctdeliver: d => bdTfAct('ctdeliver', d.id),
    ctcollect: () => {}, ctcancel: () => {}, ctpost: () => {} });   // SBX-4: offline only the townsfolk's work; posting, cancelling and collecting are online (src/online.js)
}
