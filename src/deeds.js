<script>
/* Anniabreen Online: deeds, the things a character has done, and the titles they earn (docs/design/DEEDS.md).
   Pure, renderer-free, network-free. Extends the rules module (SF) with SF.DEEDS. The same file is evaluated by the server
   (shared/game-rules-adapter.js), so offline and online count one way.

   A deed is recognition only: no gold, no items, no power, no levels. Nobody is ever told how many others have done one.
   What a character carries ({ m, d, w }) is small and bounded:
     m   what has been counted so far, by key; a count stops at the most any deed asks for
     d   the deeds done: id → when (seconds since the epoch; 1 = done before deeds were kept, so no day is known)
     w   the title worn: a deed's id, 'beta' (the beta's title), 'none' (the craft title alone), or absent (never chosen)
   Things the character already carries elsewhere (skills, finished work, the king's audience, a house, a guild) are not counted
   twice: they arrive as facts, and D.sync looks at them. */
(function (root) {
'use strict';
const SF = root.SF; if (!SF) return;
const D = {};

D.GROUPS = [
  ['first', 'First times'],
  ['deep', 'The deep places'],
  ['named', 'Names on the wind'],
  ['mastery', 'Masteries'],
  ['work', 'Work and roads'],
  ['wild', 'The wilds']
];
/* the lord at the foot of each dungeon, the champions of the blood altars, and the named foes of the wild places. The names are
   shown once met; where any of them keeps is never said (tests/server/unit/deeds.test.ts keeps these in step with the world) */
D.LORDS = { bellkeeper: 'The Bellkeeper', false_king: 'The False King', hollow_mother: 'The Hollow Mother', gilded_wyrm: 'The Gilded Wyrm', sorrow_lich: 'The Lich of Sorrowstone', archdaemon: 'The Archdaemon' };
D.CHAMPIONS = { altar_thornback: 'Thornback', altar_cairnking: 'The Cairn King', altar_mirewarden: 'The Mirewarden', altar_grudmaw: 'Grudmaw' };
D.FOES = { np_brask: 'Brask Sixfinger', np_gullet: 'Old Gullet', np_halvard: 'Sergeant Halvard', np_ysk: 'Ysk of the High Nests', np_vargha: 'Vargha Tallowhand', np_greymuzzle: 'Greymuzzle',
  np_marra: 'Marra Quickwater', np_coil: 'The Reed Coil', np_brothers: 'The Quarrelling Brothers', np_threnody: 'Old Threnody', np_snagtooth: 'Snagtooth', np_slate: 'The Slate Warden',
  np_shift: 'The Ninth Shift', np_thornhide: 'Thornhide', np_lodger: 'The Last Lodger', np_quillon: 'Scholar Quillon' };
const LORDS = Object.keys(D.LORDS), CHAMPIONS = Object.keys(D.CHAMPIONS), FOES = Object.keys(D.FOES);
/* a creature everyone who fought it is credited with, not only whoever struck last */
D.marked = type => Object.prototype.hasOwnProperty.call(D.LORDS, type) || Object.prototype.hasOwnProperty.call(D.CHAMPIONS, type) || Object.prototype.hasOwnProperty.call(D.FOES, type);

/* [id, group, name, what to do, need, source, title, more]
   source: a counted key; an array of keys (how many of them are done); or 'fact:x' (D.sync) */
const L = [
  ['slay1', 'first', 'First of Many', 'Bring down a creature.', 1, 'slain'],
  ['bind1', 'first', 'Steady Hands', 'Bandage a wound.', 1, 'bind'],
  ['cast1', 'first', 'Words with Weight', 'Cast a spell.', 1, 'cast'],
  ['make1', 'first', 'Made by Hand', 'Make something with your own hands.', 1, 'make'],
  ['tame1', 'first', 'It Followed Me Home', 'Tame a wild animal.', 1, 'tame'],
  ['ride1', 'first', 'Off Your Feet', 'Ride your own mount.', 1, 'ride'],
  ['camp1', 'first', 'Under Open Sky', 'Make camp in the wild.', 1, 'camp'],
  ['voyage1', 'first', 'Other Shores', 'Travel by boat, ferry or moongate.', 1, 'voyage'],
  ['court', 'first', 'Before the Throne', 'Speak with Lord Scottish in the castle at Abeerdoom.', 1, 'fact:court'],
  ['treasure1', 'first', 'X on the Paper', 'Follow a treasure map and dig up the chest.', 1, 'treasure'],
  ['home', 'first', 'A Door of Your Own', 'Raise a house of your own.', 1, 'fact:house'],
  ['party1', 'first', 'In Good Company', 'Join a party.', 1, 'party', null, { online: true }],
  ['guild', 'first', 'One of Ours', 'Join a guild, or found one.', 1, 'fact:guild', null, { online: true }],

  ['bell', 'deep', 'The Bell Falls Silent', 'Defeat the Bellkeeper, at the foot of the Sunken Bell.', 1, 'b:bellkeeper', 'Bellbreaker'],
  ['liar', 'deep', 'No Such King', 'Defeat the False King, at the foot of the Liar\'s Keep.', 1, 'b:false_king', 'Crowncracker'],
  ['hollow', 'deep', 'Out of the Hollow', 'Defeat the Hollow Mother, at the foot of Hollowdeep.', 1, 'b:hollow_mother', 'Stonehearted'],
  ['gilt', 'deep', 'All That Glitters', 'Defeat the Gilded Wyrm, at the foot of the Gilt Maw.', 1, 'b:gilded_wyrm', 'Wyrmbane'],
  ['sorrow', 'deep', 'An End to Sorrow', 'Defeat the Lich of Sorrowstone.', 1, 'b:sorrow_lich', 'Griefender'],
  ['tithe', 'deep', 'The Tithe Repaid', 'Defeat the Archdaemon, at the foot of Wyrmhold.', 1, 'b:archdaemon', 'Tithebreaker'],
  ['deep6', 'deep', 'Every Last Stair', 'Defeat the lord of each of the six dungeons.', 6, LORDS.map(k => 'b:' + k), 'Lord of the Deep Stair', { names: 'LORDS' }],
  ['altar1', 'deep', 'Blood Answers', 'Defeat a champion called up at a blood altar.', 1, CHAMPIONS.map(k => 'b:' + k)],
  ['altar4', 'deep', 'The Altars Lie Quiet', 'Defeat all four champions of the blood altars.', 4, CHAMPIONS.map(k => 'b:' + k), 'Altar-Queller', { names: 'CHAMPIONS' }],

  ['named1', 'named', 'It Had a Name', 'Defeat one of the named foes of the wild places.', 1, FOES.map(k => 'b:' + k)],
  ['named5', 'named', 'A Short List', 'Defeat five different named foes.', 5, FOES.map(k => 'b:' + k), 'Name-Taker'],
  ['named16', 'named', 'No Names Left', 'Defeat all sixteen named foes.', 16, FOES.map(k => 'b:' + k), 'Last Name Spoken', { names: 'FOES' }],

  ['skill60', 'mastery', 'A Trade of Your Own', 'Raise any skill to 60.', 1, 'fact:s600'],
  ['skill80', 'mastery', 'Well Practised', 'Raise any skill to 80.', 1, 'fact:s800'],
  ['skill100', 'mastery', 'Nothing Left to Teach', 'Raise any skill to 100.', 1, 'fact:s1000'],
  ['gm3', 'mastery', 'Three Times Over', 'Raise three skills to 100.', 3, 'fact:s1000', 'Thrice Grandmaster'],
  ['gm7', 'mastery', 'The Whole Measure', 'Raise seven skills to 100.', 7, 'fact:s1000', 'Paragon'],
  ['fine1', 'mastery', 'Better Than It Had to Be', 'Make an exceptional piece.', 1, 'fine'],
  ['fine50', 'mastery', 'Worth Signing', 'Make 50 exceptional pieces.', 50, 'fine', 'Finehand'],
  ['make500', 'mastery', 'The Busy Bench', 'Make 500 things.', 500, 'make', 'Tireless Maker'],
  ['cast500', 'mastery', 'A Voice for Power', 'Cast 500 spells.', 500, 'cast', 'Spellworn'],
  ['bind250', 'mastery', 'Miles of Linen', 'Bandage 250 wounds.', 250, 'bind', 'Woundbinder'],

  ['work5', 'work', 'A Useful Sort', 'Finish 5 pieces of work from the journal.', 5, 'fact:work'],
  ['work15', 'work', 'Known at Every Door', 'Finish 15 pieces of work.', 15, 'fact:work', 'Trusted Hand'],
  ['work40', 'work', 'What Would They Do Without You', 'Finish 40 pieces of work.', 40, 'fact:work', 'Pillar of the Realm'],
  ['ledger', 'work', 'The Ledger Closed', 'See the Winter Ledger through to its end.', 1, 'fact:ledger', 'Ledgerkeeper'],
  ['escort1', 'work', 'Safely There', 'Bring a traveller to the town they asked for.', 1, 'escort'],
  ['escort10', 'work', 'Never Lost One Yet', 'Bring 10 travellers safely to town.', 10, 'escort', 'Friend of the Road'],
  ['treasure5', 'work', 'The Shovel Knows', 'Dig up 5 treasure chests.', 5, 'treasure', 'Mapfollower'],
  ['ore500', 'work', 'Half a Mountain', 'Mine 500 ore.', 500, 'ore', 'Hillbreaker'],
  ['wood500', 'work', 'Somebody\'s Forest', 'Cut 500 logs.', 500, 'wood', 'Timberhand'],
  ['fish200', 'work', 'The Sea Provides', 'Land 200 fish.', 200, 'fish', 'Saltsleeve'],

  ['slay100', 'wild', 'The Hundredth', 'Bring down 100 creatures.', 100, 'slain'],
  ['slay1000', 'wild', 'A Thousand Quiet Mornings', 'Bring down 1,000 creatures.', 1000, 'slain', 'Warden of the Wilds'],
  ['dead100', 'wild', 'Stay Down', 'Put 100 of the undead back to rest.', 100, 'undead', 'Gravewarden'],
  ['tame25', 'wild', 'Friend to Fur and Hoof', 'Tame 25 animals.', 25, 'tame', 'Beastfriend']
];
D.LIST = L.map(([id, group, n, how, need, src, title, more]) => Object.assign({ id, group, n, how, need, src, title: title || null }, more || {}));
D.BY = {}; for (const d of D.LIST) D.BY[d.id] = d;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), whole = v => Number.isSafeInteger(v) && v > 0;
/* the most each key ever has to hold, and which deeds look at it */
D.TOP = {}; const USES = {};
for (const d of D.LIST) for (const k of Array.isArray(d.src) ? d.src : d.src.startsWith('fact:') ? [] : [d.src]) { D.TOP[k] = Math.max(D.TOP[k] || 0, Array.isArray(d.src) ? 1 : d.need); (USES[k] = USES[k] || []).push(d); }
const BY_FACT = D.LIST.filter(d => typeof d.src === 'string' && d.src.startsWith('fact:'));
D.BETA = 'beta'; D.NONE = 'none';

D.fresh = () => ({ m: {}, d: {} });
/* a saved state read back: only what is known, never more than it can hold */
D.clean = raw => {
  const o = D.fresh(); if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return o;
  const m = raw.m, d = raw.d;
  if (m && typeof m === 'object') for (const k in D.TOP) if (has(m, k) && whole(m[k])) o.m[k] = Math.min(D.TOP[k], m[k]);
  if (d && typeof d === 'object') for (const x of D.LIST) if (has(d, x.id) && whole(d[x.id])) o.d[x.id] = d[x.id];
  if (raw.w === D.BETA || raw.w === D.NONE || (typeof raw.w === 'string' && has(D.BY, raw.w) && D.BY[raw.w].title && o.d[raw.w])) o.w = raw.w;
  return o;
};

/* how far along a deed is */
D.have = (d, st, facts) => { const v = Array.isArray(d.src) ? d.src.reduce((a, k) => a + (st.m[k] ? 1 : 0), 0) : d.src.startsWith('fact:') ? ((facts || {})[d.src.slice(5)] | 0) : st.m[d.src] || 0;
  return st.d[d.id] ? d.need : Math.min(d.need, v); };

/* what happened, in the game's own event words (game.js questEvent, the server's QEvent) → [key, how many]. A practice creature, a
   smelted bar and a creature killed for someone else are not counted here: the callers send 'slain' only for a real kill */
D.keys = e => {
  switch (e.type) {
    case 'slain': return [['slain', 1], ...(e.undead ? [['undead', 1]] : []), ...(D.marked(e.mon) ? [['b:' + e.mon, 1]] : [])];
    case 'shared': return D.marked(e.mon) ? [['b:' + e.mon, 1]] : [];
    case 'harvest': return e.skill === 'mining' ? [['ore', e.qty]] : e.skill === 'lumberjacking' ? [['wood', e.qty]] : e.skill === 'fishing' ? [['fish', e.qty]] : [];
    case 'make': return e.exceptional ? [['make', 1], ['fine', 1]] : [['make', 1]];
    case 'bandage': return [['bind', 1]];
    case 'cast': return [['cast', 1]];
    case 'tame': return [['tame', 1]];
    case 'ride': return [['ride', 1]];
    case 'camp': return e.op === 'made' ? [['camp', 1]] : [];
    case 'voyage': return [['voyage', 1]];
    case 'escort': return e.op === 'done' ? [['escort', 1]] : [];
    case 'party': return e.op === 'join' ? [['party', 1]] : [];
    case 'treasure': return [['treasure', 1]];
  }
  return [];
};
/* note(st, e, now): count it. → { moved, got }: whether anything changed, and the deeds this finished. now: seconds since the epoch */
D.note = (st, e, now) => {
  let moved = false; const got = [];
  for (const [k, n] of D.keys(e)) {
    const top = D.TOP[k], was = st.m[k] || 0; if (!top || was >= top || !whole(n)) continue;
    st.m[k] = Math.min(top, was + n); moved = true;
    for (const d of USES[k]) if (!st.d[d.id] && D.have(d, st) >= d.need) { st.d[d.id] = now; got.push(d.id); }
  }
  return { moved, got };
};
/* facts(ch, more): what a character's own state already says. more: { house, guild } true or false (whoever asks knows) */
D.facts = (skills, quests, more) => {
  const f = { s600: 0, s800: 0, s1000: 0, work: 0, ledger: 0, court: 0, house: more && more.house ? 1 : 0, guild: more && more.guild ? 1 : 0 };
  for (const k in skills || {}) { const v = skills[k].v; if (v >= 600) f.s600++; if (v >= 800) f.s800++; if (v >= 1000) f.s1000++; }
  for (const id in quests || {}) if (quests[id] && quests[id].s === 'done') { if (id === 'COURT') f.court = 1; else { f.work++; if (/^WL6[KTC]$/.test(id)) f.ledger = 1; } }
  if (more && more.court) f.court = 1;
  return f;
};
/* sync(st, facts, now): the deeds those facts finish. now 1: they were done before deeds were kept */
D.sync = (st, facts, now) => { const got = []; for (const d of BY_FACT) if (!st.d[d.id] && (facts[d.src.slice(5)] | 0) >= d.need) { st.d[d.id] = now; got.push(d.id); } return got; };

/* the title worn before the craft title: null when none was ever chosen (the caller's own default stands), '' for none */
D.title = (st, honour) => { const w = st && st.w; if (!w) return null; if (w === D.NONE) return ''; if (w === D.BETA) return honour || null; return st.d[w] && has(D.BY, w) && D.BY[w].title || null; };
/* wear(st, id, honour): '' puts every title away. → a refusal, or null */
D.wear = (st, id, honour) => {
  if (id === D.NONE) { st.w = D.NONE; return null; }
  if (id === D.BETA) { if (!honour) return 'You have not earned that title.'; st.w = D.BETA; return null; }
  if (typeof id !== 'string' || !has(D.BY, id) || !D.BY[id].title || !st.d[id]) return 'You have not earned that title.';
  st.w = id; return null;
};
/* the titles there are to choose from, newest first */
D.titles = (st, honour) => D.LIST.filter(d => d.title && st.d[d.id]).sort((a, b) => st.d[b.id] - st.d[a.id]).map(d => [d.id, d.title]).concat(honour ? [[D.BETA, honour]] : []);
/* what is nearest to done, for "Within reach": begun deeds by how far along they are, then first times not yet had */
D.near = (st, facts, n, online) => {
  const open = D.LIST.filter(d => !st.d[d.id] && (online || !d.online)).map(d => ({ d, f: D.have(d, st, facts) / d.need }));
  const begun = open.filter(x => x.f > 0).sort((a, b) => b.f - a.f), seen = new Set(), out = [];
  for (const { d } of begun.concat(open.filter(x => !x.f))) { const k = Array.isArray(d.src) ? d.src[0] : d.src; if (seen.has(k)) continue; seen.add(k); out.push(d); if (out.length >= n) break; }   // one deed of a kind
  return out;
};
SF.DEEDS = D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
