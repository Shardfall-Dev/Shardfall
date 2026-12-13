<script>
/* Shardfall notice boards and escort journeys (UOR-9b notice boards, UOR-1d escort quests; docs/design/BOARDS_AND_ESCORTS.md).
   Pure, renderer-free, network-free. Extends the rules module (SF) with SF.BOARD and SF.ESCORT. The same file is evaluated by the
   server (shared/game-rules-adapter.js), so offline and online follow one set of rules.

   NOTICE BOARDS. Every town keeps a board at its bank (the keeper reads it out to you). Anyone may pin a short notice: a title (one
   line, SF.BOARD.TITLE characters) and a body (SF.BOARD.LINES lines, SF.BOARD.BODY characters), cleaned the way a book's page and
   overhead speech are cleaned (SF.BOOK.clean: control and bidirectional characters out). A notice stays SF.BOARD.DAYS days, then the
   board sweeps it; an author may take their own down at any time, and a Game Master any. One account keeps at most SF.BOARD.PER_WHO
   notices on one board, a board holds SF.BOARD.CAP, and one account pins at most one every SF.BOARD.GAP_MS (the pace is kept in
   memory, not saved). `who` is whatever keeps authorship apart: the account online, 'you' offline; it is never shown to a reader.

   ESCORTS. At a town's bank the clerk tells of travellers who want to be walked to another town (a merchant, a noble, a pilgrim, a
   seeker): SF.ESCORT.offers(town, now) is a pure function of the town and the quarter-hour, so every client and the server see the
   same two. Taking one makes the traveller step out beside you and follow your steps (they walk where you walked); only one at a
   time; a traveller waits no more than SF.ESCORT.timeout(...) seconds, loses nerve when something hostile comes near, and bolts when
   it is gone; when you stand with them at the destination's bank the clerk pays the fee, once. Leaving the world, dying, or
   getting far from them ends the journey (nothing is saved, so no save format changes). */
(function (root) {
const SF = root.SF; if (!SF || !SF.BOOK) return;

/* ---------------- notice boards ---------------- */
const BD = { TITLE: 40, BODY: 240, LINES: 5, DAYS: 7, CAP: 40, PER_WHO: 3, GAP_MS: 60000, BY: 30 };
BD.TTL_MS = BD.DAYS * 86400000;
BD.TOWNS = ['quay', 'abeerdoom', 'skara', 'mynoc', 'vespar', 'moonglen'];
BD.NAMES = { quay: 'the Quay', abeerdoom: 'Abeerdoom', skara: 'Brackenwold', mynoc: 'Mynoc', vespar: 'Vespar', moonglen: 'Moonglen' };
/* the board a bank keeper keeps: by the keeper's town; the Quay's banker (Odile) has no town in the data */
BD.townOf = post => post && post.role === 'banker' ? (post.town || (/^Odile\b/.test(post.name || '') ? 'quay' : null)) : null;
BD.create = () => ({ seq: 0, posts: [] });
const cleanTitle = s => SF.BOOK.clean(s, BD.TITLE, 1), cleanBody = s => SF.BOOK.clean(s, BD.BODY, BD.LINES);
/* a saved board read defensively (anything may be in a row): bad posts dropped, text cleaned again, the count capped */
BD.load = raw => {
  const st = BD.create(); if (!raw || typeof raw !== 'object') return st;
  st.seq = Number.isSafeInteger(raw.seq) && raw.seq >= 0 ? raw.seq : 0;
  for (const p of Array.isArray(raw.posts) ? raw.posts : []) {
    if (!p || !Number.isSafeInteger(p.id) || p.id < 1 || !BD.TOWNS.includes(p.town) || !Number.isFinite(p.at) || !Number.isFinite(p.exp) || typeof p.who !== 'string') continue;
    const title = cleanTitle(p.title), body = cleanBody(p.body), by = SF.BOOK.clean(typeof p.by === 'string' ? p.by : '', BD.BY, 1); if (!title || !by) continue;
    st.posts.push({ id: p.id, town: p.town, at: p.at, exp: Math.min(p.exp, p.at + BD.TTL_MS), title, body, by, who: p.who.slice(0, 64) }); st.seq = Math.max(st.seq, p.id);
  }
  /* QA-005 (#434): a notice id is unique (take-down finds a notice by it): a repeated id gets a new one, in pinning order, so the
     repair is the same on every load and no notice is lost; past the bound, the newest are kept */
  st.posts.sort((a, b) => a.at - b.at || a.id - b.id);
  const ids = new Set(); for (const p of st.posts) { if (ids.has(p.id)) p.id = ++st.seq; ids.add(p.id); }
  if (st.posts.length > BD.CAP * BD.TOWNS.length) st.posts.splice(0, st.posts.length - BD.CAP * BD.TOWNS.length);
  return st;
};
BD.sweep = (st, now) => { const n = st.posts.length; st.posts = st.posts.filter(p => p.exp > now); return n - st.posts.length; };
/* what a reader sees: newest first, never the author's account; mine is whether the reader pinned it */
BD.view = (st, town, now, who) => st.posts.filter(p => p.town === town && p.exp > now).sort((a, b) => b.at - a.at || b.id - a.id)
  .map(p => ({ id: p.id, title: p.title, body: p.body, by: p.by, at: p.at, left: Math.max(0, p.exp - now), mine: !!who && p.who === who }));
BD.post = (st, o) => {
  const now = o.now; BD.sweep(st, now);
  if (!BD.TOWNS.includes(o.town)) return { ok: false, reason: 'There is no board here.' };
  const title = cleanTitle(o.title), body = cleanBody(o.body), by = SF.BOOK.clean(String(o.by || ''), BD.BY, 1);
  if (!title) return { ok: false, reason: 'A notice needs a title.' };
  if (!body) return { ok: false, reason: 'A notice needs a few words under its title.' };
  if (!by || !o.who) return { ok: false, reason: 'A notice is pinned under a name.' };
  const mine = st.posts.filter(p => p.town === o.town && p.who === o.who).length;
  if (mine >= BD.PER_WHO) return { ok: false, reason: `You have ${BD.PER_WHO} notices on this board already. Take one down first.` };
  if (st.posts.filter(p => p.town === o.town).length >= BD.CAP) return { ok: false, reason: 'The board is full. Come back when a notice has come down.' };
  const gap = st.gap || (st.gap = new Map()), last = gap.get(o.who) || 0;
  if (now - last < BD.GAP_MS) return { ok: false, reason: 'Give the board a minute before the next notice.' };
  gap.set(o.who, now); if (gap.size > 2000) for (const [k, v] of gap) if (now - v > BD.GAP_MS) gap.delete(k);
  const p = { id: ++st.seq, town: o.town, at: now, exp: now + BD.TTL_MS, title, body, by, who: String(o.who).slice(0, 64) }; st.posts.push(p);
  return { ok: true, post: p };
};
/* an author takes their own down; a Game Master (gm true) any */
BD.remove = (st, id, who, gm) => {
  const i = st.posts.findIndex(p => p.id === id); if (i < 0) return { ok: false, reason: 'That notice is gone already.' };
  const p = st.posts[i]; if (!gm && p.who !== who) return { ok: false, reason: 'That is not your notice to take down.' };
  st.posts.splice(i, 1); return { ok: true, post: p };
};
/* the saved form (the pace map is not kept) */
BD.pack = st => ({ seq: st.seq, posts: st.posts.map(p => ({ id: p.id, town: p.town, at: p.at, exp: p.exp, title: p.title, body: p.body, by: p.by, who: p.who })) });
SF.BOARD = BD;

/* ---------------- escort journeys ---------------- */
const E = { SLOT_MS: 900000, OFFERS: 2, COOL_MS: 480000, NERVE: 3, NERVE_R: 8, NERVE_GAP_S: 12, NEAR: 9, LOST: 45, LOST_S: 12, SPEED: .94, ARRIVE_R: 9 };
/* the towns a traveller may ask for; (x, y) is the bank the journey ends at (the keeper's post). isle: Brackenwold and Moonglen lie over water:
   the ferry (mainland landing to Brackenwold) and the boat (Vespar to Moonglen) carry the traveller along with the escort */
E.TOWNS = { abeerdoom: { n: 'Abeerdoom', x: 398.5, y: 1023.6 }, skara: { n: 'Brackenwold', x: 827.5, y: 850.4, isle: true }, mynoc: { n: 'Mynoc', x: 1387.5, y: 386.7 }, vespar: { n: 'Vespar', x: 1868.5, y: 773.4 }, moonglen: { n: 'Moonglen', x: 2325.5, y: 834.6, isle: true } };
E.IDS = Object.keys(E.TOWNS);
/* who asks: kind → [label, pay multiplier, first names, family names, what they say on setting out] */
E.KINDS = {
  merchant: { n: 'merchant', mult: 1,   first: ['Corwin', 'Hesper', 'Dalla', 'Ivor', 'Mirren', 'Tobias'], last: ['Vane', 'Ashdown', 'Pell', 'Marrow', 'Thatcher', 'Lowe'], say: 'My wares will not sell themselves on the road. Lead on.' },
  noble:    { n: 'noble',    mult: 1.5, first: ['Aldric', 'Elowen', 'Rhys', 'Isolde', 'Perrin', 'Maelis'], last: ['of Hartwell', 'of Greycastle', 'Valmont', 'of the Seven Oaks', 'Aubrey', 'Fenwick'], say: 'I do hope the road is quiet. Do keep close.' },
  pilgrim:  { n: 'pilgrim',  mult: .8,  first: ['Brother Anselm', 'Sister Wren', 'Old Tam', 'Marta', 'Jory', 'Sister Olwen'], last: ['', '', '', '', '', ''], say: 'Walk on, friend. I will keep your pace.' },
  seeker:   { n: 'seeker',   mult: 1.2, first: ['Kestrel', 'Rook', 'Sable', 'Wynn', 'Fenn', 'Lark'], last: ['Dunmore', 'Hale', 'Quill', 'Rushmere', 'Teague', 'Ward'], say: 'There is a name I must find in that town. Quickly now.' } };
E.KIND_IDS = Object.keys(E.KINDS);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
E.dist = (a, b) => Math.hypot(E.TOWNS[a].x - E.TOWNS[b].x, E.TOWNS[a].y - E.TOWNS[b].y);
E.CROSS = 25;   // gold more for each end of the journey that lies over water
E.pay = (kind, from, to) => Math.max(20, Math.round((25 + E.dist(from, to) * .06 + (E.TOWNS[from].isle ? E.CROSS : 0) + (E.TOWNS[to].isle ? E.CROSS : 0)) * E.KINDS[kind].mult / 5) * 5);
/* a traveller's health: a blow from a beast or a brigand can cut them down (the escort fails; no penalty beyond that) */
E.HP = { merchant: 40, noble: 35, pilgrim: 30, seeker: 55 };
/* seconds a traveller waits: the walk at the traveller's pace, doubled, and two minutes */
E.timeout = (from, to) => Math.round(120 + 2 * E.dist(from, to) / (SF.WALK * E.SPEED));
E.slot = now => Math.floor(now / E.SLOT_MS);
/* the travellers asking in a town this quarter-hour: the same for everyone, nothing stored */
E.offers = (town, now) => {
  if (!E.TOWNS[town]) return []; const slot = E.slot(now), out = [], others = E.IDS.filter(t => t !== town), seen = new Set();
  for (let i = 0; i < E.OFFERS; i++) {
    const h = hash(town + '|' + slot + '|' + i), kind = E.KIND_IDS[h % E.KIND_IDS.length], K = E.KINDS[kind];
    const first = K.first[(h >>> 4) % K.first.length], last = K.last[(h >>> 9) % K.last.length], to = others[(h >>> 14) % others.length];
    const name = (first + (last ? ' ' + last : '')).trim(); if (seen.has(name)) continue; seen.add(name);
    out.push({ id: town + '.' + slot + '.' + i, kind, name, from: town, to, pay: E.pay(kind, town, to), secs: E.timeout(town, to), until: (slot + 1) * E.SLOT_MS });
  }
  return out;
};
/* an offer by its id, if it is still on offer (the quarter-hour has not turned); else null */
E.offer = (id, now) => { const m = /^([a-z]+)\.(\d+)\.(\d)$/.exec(String(id || '')); if (!m) return null; return E.offers(m[1], now).find(o => o.id === id) || null; };
/* the journey a character is on (kept in memory with the traveller), from an offer taken at `now` */
E.start = (o, now) => ({ id: o.id, kind: o.kind, name: o.name, from: o.from, to: o.to, pay: o.pay, deadline: now + o.secs * 1000, nerve: E.NERVE, nerveAt: -1e9, startedAt: now, hp: E.HP[o.kind], max: E.HP[o.kind] });
/* the whole refusal ladder for taking one: not already on a journey, rested, the offer still stands, and the clerk is in its town */
E.takeRefusal = (st, now, town, offerId, coolUntil) => {
  if (st) return `You are already escorting ${st.name}. Finish that journey first.`;
  if (coolUntil && now < coolUntil) return `The clerks have no one for you yet. Try again in ${Math.ceil((coolUntil - now) / 60000)} minute${Math.ceil((coolUntil - now) / 60000) === 1 ? '' : 's'}.`;
  const o = E.offer(offerId, now); if (!o || o.from !== town) return 'That traveller has found another escort.';
  return null;
};
/* the fee is due when the character stands at the destination's bank with the traveller beside them */
E.claimRefusal = (st, now, town, near) => {
  if (!st) return 'You are not escorting anyone.';
  if (town !== st.to) return `${st.name} wants ${E.TOWNS[st.to].n}, not here.`;
  if (!near) return `${st.name} is not with you. Wait for them.`;
  if (now > st.deadline) return `${st.name} gave up waiting.`;
  return null;
};
/* one second of the journey: what ends it, or what costs nerve. threat: a hostile creature close to the traveller. dist: how far
   the traveller is from the escort; far: seconds already spent that far. Returns { end: 'late'|'nerve'|'lost'|null, nerve, line }. */
E.tick = (st, now, threat, far) => {
  if (now > st.deadline) return { end: 'late' };
  if (far >= E.LOST_S) return { end: 'lost' };
  if (threat && (now - st.nerveAt) / 1000 >= E.NERVE_GAP_S) { st.nerve--; st.nerveAt = now; return st.nerve <= 0 ? { end: 'nerve' } : { end: null, line: st.nerve === 1 ? 'We must get out of here!' : 'Something is watching us…' }; }
  return { end: null };
};
/* what the fee is if they arrive shaken: full at 3 nerve, a fifth off for each point lost */
E.fee = st => Math.max(5, Math.round(st.pay * (1 - .2 * (E.NERVE - st.nerve)) / 5) * 5);
/* a blow lands on the traveller: health down; { end: 'slain' } when it is gone (the escort fails; there is no rest to wait out) */
E.hurt = (st, dmg) => { st.hp = Math.max(0, st.hp - Math.max(0, dmg)); return st.hp <= 0 ? { end: 'slain' } : { end: null }; };
/* the rest before another journey is offered: a success rests a while, a drop or a death not at all, any other failure half as long */
E.rest = why => why === 'claimed' ? E.COOL_MS : why === 'dropped' || why === 'slain' ? 0 : E.COOL_MS / 2;
/* kept across a restart or a reload: the journey as plain numbers, and how it comes back (within GRACE of being parked, its time not running meanwhile) */
E.GRACE_MS = 600000;
E.park = (st, now) => ({ st: JSON.parse(JSON.stringify(st)), at: now });
E.resume = (row, now) => {
  const st = row && row.st; if (!st || !E.KINDS[st.kind] || !E.TOWNS[st.from] || !E.TOWNS[st.to] || typeof st.name !== 'string' || st.name.length > 60) return null;
  for (const k of ['pay', 'deadline', 'nerve', 'nerveAt', 'startedAt', 'hp', 'max']) if (!Number.isFinite(st[k])) return null;
  if (!(row.at <= now + 60000) || now - row.at > E.GRACE_MS || st.hp <= 0 || st.hp > st.max || st.max > 200 || st.nerve <= 0 || st.nerve > E.NERVE || st.pay < 0 || st.pay > 5000) return null;
  const r = JSON.parse(JSON.stringify(st)); r.deadline += Math.max(0, now - row.at); if (r.deadline <= now) return null; return r;
};
E.END = { slain: 'was cut down on the road.', late: 'waited long enough and has gone off on their own.', nerve: 'has lost their nerve and bolted for the nearest town.', lost: 'lost sight of you and turned back.' };
E.LINES = { slain: 'Ahh! No…', back: 'There you are. Let us go on.', bolt: 'I cannot go on!', late: 'We are too late.', thanks: 'Safely there. Thank you.' };
SF.ESCORT = E;

/* ---------------- contracts and bounties (SBX-4, docs/design/CONTRACTS.md) ----------------
   A player posts a job on a town's board and the bank keeper holds the reward (escrow): the gold leaves the poster when the job is
   posted and only ever goes to whoever does the job, or back to the poster. Kinds:
     deliver  bring qty of an item (bought, gathered or crafted) to the bank in town `to` (the posting town too: a craft or fetch
              order); the clerk pays the reward and keeps the goods for the poster, who collects them at any bank.
     hunt     slay n creatures of a kind, counted only after the contract is taken at the board; the reward is claimed back at the
              board it was posted on.
     bounty   a price on a murderer's head (owner decision 2026-12-13: only on a red). Paid to the character whose blow kills that
              character while it is still a murderer (never one of the target's own account); collected at any bank.
   Posting costs a fee (a gold sink, never refunded). A contract lapses after DAYS; the reward then waits for the poster at any bank
   (so does a reward cancelled before anyone did the job). Nothing here touches gold: the server (and the offline page for the
   townsfolk's own contracts) moves it; these are the rules both follow. */
const C = { DAYS: 7, FEE_PCT: .05, FEE_MIN: 10, REWARD_MIN: 50, BOUNTY_MIN: 100, REWARD_MAX: 1000000, QTY_MAX: 500, PIECES_MAX: 20, HUNT_MAX: 30,
  PER_WHO: 3, CAP: 30, NOTE: 80, TAKEN_MAX: 3, BY: 30, PARCELS_MAX: 20 };   // PARCELS_MAX: lots the bank keeps for one character before it refuses more (collect first)
C.TTL_MS = C.DAYS * 86400000;
C.KINDS = ['deliver', 'hunt', 'bounty'];
/* creatures a hunt may name (their ids in the bestiary, the name the board shows); kills of any other kind never count */
C.HUNT = { rat: 'dock rats', slime: 'bog slimes', boar: 'reed boars', snapper: 'mud snappers', spider: 'mire spiders', hound: 'marsh hounds', smuggler: 'brine smugglers',
  wisp: 'ash wisps', orc: 'orcs', lizardman: 'lizardmen', harpy: 'harpies', dire_wolf: 'dire wolves', giant_spider: 'giant spiders', gargoyle: 'gargoyles', troll: 'trolls',
  ettin: 'ettins', earth_elemental: 'earth elementals' };
C.HUNT_IDS = Object.keys(C.HUNT);
C.fee = reward => Math.max(C.FEE_MIN, Math.ceil(reward * C.FEE_PCT));
C.cost = reward => reward + C.fee(reward);
C.note = s => SF.BOOK.clean(typeof s === 'string' ? s : '', C.NOTE, 1);
/* an item a delivery may ask for: tradeable, not coin (gold and notes are what pays), not a container (its contents would ride along) */
C.goodRefusal = def => {
  const d = def && Object.prototype.hasOwnProperty.call(SF.ITEMS, def) ? SF.ITEMS[def] : null;
  if (!d) return 'There is no such item.';
  if (d.cat === 'coin' || def === 'gold') return 'Gold is the reward, not the goods.';
  if (!d.trade) return 'That cannot be traded.';
  if (d.container || d.cap || d.lockable) return 'Ask for the goods, not a container.';
  if (d.cat === 'deed' || /^deed_|^shipdeed_|_contract$/.test(def)) return 'Deeds and contracts change hands in a trade, not through the board.';
  return null;
};
/* the most of an item one delivery may ask for: stacks by count, single pieces (arms, armour, tools) fewer */
C.qtyMax = def => SF.ITEMS[def] && SF.ITEMS[def].stack ? C.QTY_MAX : C.PIECES_MAX;
/* how much of a delivery's item a container holds (stacks by quantity, pieces one each); containers inside are not looked into */
C.countIn = (items, def) => { let n = 0; for (const it of items || []) if (it && it.id === def && !(it.items && it.items.length)) n += SF.ITEMS[def] && SF.ITEMS[def].stack ? (it.qty | 0) : 1; return n; };
/* why a post is refused, or null. o: { kind, reward, gold (what the poster holds in bank and pack), town, item, qty, to, mon, n,
   target: { name, red, sameAccount } | null, mine (open contracts this account has on this board), here (on this board) } */
C.postRefusal = o => {
  if (!BD.TOWNS.includes(o.town)) return 'There is no board here.';
  if (!C.KINDS.includes(o.kind)) return 'Post a delivery, a hunt or a bounty.';
  const min = o.kind === 'bounty' ? C.BOUNTY_MIN : C.REWARD_MIN;
  if (!Number.isSafeInteger(o.reward) || o.reward < min || o.reward > C.REWARD_MAX) return `Offer a reward from ${min} to ${C.REWARD_MAX.toLocaleString('en-GB')} gold.`;
  if (o.mine >= C.PER_WHO) return `You have ${C.PER_WHO} contracts on this board already.`;
  if (o.here >= C.CAP) return 'The board has no room for more contracts. Come back when one is done.';
  if (o.kind === 'deliver') {
    const why = C.goodRefusal(o.item); if (why) return why;
    if (!Number.isSafeInteger(o.qty) || o.qty < 1 || o.qty > C.qtyMax(o.item)) return `Ask for 1 to ${C.qtyMax(o.item)}.`;
    if (!BD.TOWNS.includes(o.to)) return 'Name the town the goods go to.';
  } else if (o.kind === 'hunt') {
    if (!Object.prototype.hasOwnProperty.call(C.HUNT, o.mon)) return 'Name a creature the board knows.';
    if (!Number.isSafeInteger(o.n) || o.n < 1 || o.n > C.HUNT_MAX) return `Ask for 1 to ${C.HUNT_MAX} kills.`;
  } else {
    const t = o.target; if (t && t.sameAccount) return 'Not on your own head.';
    if (!t || !t.red) return 'No murderer by that name walks the realm now. A bounty may only be set on a red.';   // one answer: the board never tells who is online
  }
  if (!(o.gold >= C.cost(o.reward))) return `That costs ${C.cost(o.reward).toLocaleString('en-GB')} gold: the reward and the clerk's fee of ${C.fee(o.reward)}.`;
  return null;
};
/* the line a board shows for a contract (the poster's account and character ids never leave the server) */
C.title = c => c.kind === 'deliver' ? `Wanted: ${c.qty} × ${SF.ITEMS[c.item] ? SF.ITEMS[c.item].n : c.item}, to ${BD.NAMES[c.to] || c.to}`
  : c.kind === 'hunt' ? `Hunt: ${c.n} ${C.HUNT[c.mon] || c.mon}` : `Bounty: ${c.tn}`;
C.view = (c, now, me, taken) => ({ id: c.id, kind: c.kind, town: c.town, title: C.title(c), by: c.by, reward: c.reward, note: c.note || '', left: Math.max(0, c.exp - now),
  mine: !!me && c.acct === me, ...(c.kind === 'deliver' ? { item: c.item, qty: c.qty, to: c.to } : c.kind === 'hunt' ? { mon: c.mon, n: c.n, ...(taken !== undefined ? { got: taken } : {}) } : { target: c.tn }) });
/* a hunt kill counts toward a taken contract: the creature's kind, a character's own kill */
C.huntCounts = (c, mon) => !!c && c.kind === 'hunt' && c.mon === mon;
/* the bounty is earned: the target dies by another account's hand while it is a murderer */
C.bountyEarned = (c, o) => !!c && c.kind === 'bounty' && c.target === o.target && o.red === true && !!o.killer && o.killerAcct !== c.tacct;
/* Offline (one player, no one else posts): the townsfolk's own work on each board, three jobs a town a day, the same for every page:
   two hunts and one delivery to that town's bank, paid by the clerk (offline gold is never authoritative). Kept per character in the
   save's cx bag: what was done, and the hunts taken with their kills. */
C.TF_GOODS = [['ore', 20, 5], ['ironbar', 10, 12], ['pine', 30, 3], ['hide', 10, 6], ['fish', 15, 4], ['cloth', 10, 7], ['meat', 12, 4], ['bandage', 20, 3], ['cookedfish', 10, 7], ['arrow', 50, 1]];
C.TF_HUNT = { rat: 6, slime: 8, boar: 12, snapper: 14, spider: 15, hound: 16, smuggler: 18, wisp: 18, orc: 20, lizardman: 20, harpy: 20, dire_wolf: 22, giant_spider: 22, gargoyle: 30, troll: 35, ettin: 40, earth_elemental: 45 };
C.TF_BY = ['Wenna the cook', 'Old Garret', 'Ysolt the tanner', 'Bram the smith', 'Mother Hesk', 'Corin the fletcher', 'Dagny the brewer', 'Ottilie the weaver', 'Sergeant Pell', 'Fennick the miller'];
C.townsfolk = (town, now) => {
  if (!BD.TOWNS.includes(town)) return []; const day = Math.floor(now / 86400000), out = [], hunts = C.HUNT_IDS;
  for (let i = 0; i < 3; i++) {
    const h = hash('tf|' + town + '|' + day + '|' + i), by = C.TF_BY[(h >>> 3) % C.TF_BY.length], id = 'tf.' + town + '.' + day + '.' + i, exp = (day + 1) * 86400000;
    if (i < 2) { let mon = hunts[(h >>> 7) % (i ? hunts.length : 9)]; if (i && out[0].mon === mon) mon = hunts[(hunts.indexOf(mon) + 1) % hunts.length]; const n = 2 + (h >>> 12) % 4; out.push({ id, kind: 'hunt', town, by, mon, n, reward: Math.max(C.REWARD_MIN, Math.round(C.TF_HUNT[mon] * n / 5) * 5), note: '', at: day * 86400000, exp, acct: 'town' }); }
    else { const g = C.TF_GOODS[(h >>> 7) % C.TF_GOODS.length], qty = g[1]; out.push({ id, kind: 'deliver', town, by, item: g[0], qty, to: town, reward: Math.max(C.REWARD_MIN, Math.round(g[2] * qty * 1.3 / 5) * 5), note: '', at: day * 86400000, exp, acct: 'town' }); }
  }
  return out;
};
SF.CONTRACT = C;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
