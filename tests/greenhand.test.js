// usage: node tests/greenhand.test.js — the Greenhand standing's pure rules (shared/greenhand.js, docs/design/GREENHAND.md):
// a new player's first 5 hours of play, renounced by saying the line twice within 30 s, never handed to a damaged record.
const G = require('../shared/greenhand.js');
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };

eq(G.PLAY_S, 18000, 'the standing lasts 5 hours of play (owner, 2026-12-06)');
const g = G.fresh(); eq(G.active(g), true, 'a new character is a Greenhand');
eq(G.active(G.veteran()), false, 'a veteran is not');
eq(G.tick(g, 3600), false, 'an hour of play does not end it'); eq(g.s, 60, 'a single tick counts at most a minute (a stalled tab)');
for (let i = 0; i < 298; i++) G.tick(g, 60); eq(G.active(g) && G.left(g) === 60, true, 'one minute left after 299 minutes');
eq(G.leftText(g), 'under a minute', 'the time left reads plainly'); eq(G.leftText({ s: 0, end: null }), '5 h', 'and in hours'); eq(G.leftText({ s: 18000 - 75 * 60, end: null }), '1 h 15 min', 'and hours with minutes');
eq(G.tick(g, 60), true, 'the tick that reaches 5 hours ends it, once'); eq(g.end, 'time', 'ended by time'); eq(G.tick(g, 60), false, 'an ended standing never ends again');
eq(G.active(g), false, 'and is no longer active');

eq([G.restored(G.fresh()), G.restored(G.veteran()), G.restored(null), G.restored({ s: 18000, end: null })], [1, .25, .25, .25], 'a Greenhand is restored to life whole, everyone else at a quarter');
eq(G.RENOUNCE_LINE, 'I WANT TO REVOKE MY GREENHAND STATUS', 'the owner\'s revoking line (2026-12-17)');
eq(G.isRenounce('I WANT TO REVOKE MY GREENHAND STATUS'), true, 'the revoking line');
eq(G.isRenounce('  i want to revoke my  greenhand status. '), true, 'case, spacing and a stop are forgiven');
eq(G.isRenounce('I WANT TO REVOKE MY GREENHAND STATUS, friend'), false, 'the line must be said on its own');
eq(G.isRenounce('I renounce my Greenhand standing'), false, 'the old renouncing line no longer works');
const r = G.fresh(); eq(G.renounce(r, 100, null), 'armed', 'the first line only arms it'); eq(G.active(r), true, 'still a Greenhand');
eq(G.renounce(r, 140, 100), 'armed', 'said again after 30 s: armed afresh, not renounced'); eq(G.renounce(r, 150, 140), 'renounced', 'said again within 30 s: renounced');
eq(r.end === 'renounced' && !G.active(r), true, 'renounced for good'); eq(G.renounce(r, 151, 150), null, 'a veteran has nothing to renounce');

eq(G.clean(undefined).end, 'veteran', 'a missing record is a veteran (a save or account from before the rule)');
eq(G.clean({ s: 'x', end: 'forever' }).end, 'veteran', 'a damaged end is a veteran, never protection');
eq(G.clean({ s: 99999, end: null }), { s: 18000, end: 'time' }, 'seconds past the limit are clamped and end it');
eq(G.clean({ s: -5, end: null }), { s: 0, end: null }, 'negative seconds are 0');
eq(G.clean({ s: 120.7, end: null }), { s: 120, end: null }, 'a good record is kept');

eq(G.harmRefusal(false, false), null, 'two veterans may fight (full loot)');
eq(!!G.harmRefusal(true, false) && !!G.harmRefusal(false, true) && !!G.harmRefusal(true, true), true, 'a Greenhand may neither harm nor be harmed by a player');
const L = o => G.lootRefusal(Object.assign({ looter: 'a', looterGh: false, killer: 'b', killerGh: false, ago: 0 }, o));
eq(L({}), null, 'a veteran may loot another veteran\'s kill (full loot)');
eq(!!L({ killerGh: true, ago: 9999 }), true, 'nobody may loot a Greenhand\'s kill');
eq(L({ killer: 'a', killerGh: true, looterGh: true }), null, 'a Greenhand loots its own kill');
eq(!!L({ looterGh: true, ago: 119 }), true, 'a Greenhand waits two minutes for another\'s kill');
eq(L({ looterGh: true, ago: 120 }), null, 'and may loot it after');
eq(L({ looterGh: true, killer: null }), null, 'a creature the wild killed is anyone\'s');
eq(!!G.stealRefusal(true) && G.stealRefusal(false) === null, true, 'a Greenhand may not steal');
eq(G.aidRefusal(true, 'innocent'), null, 'a Greenhand may help an innocent');
eq(G.aidRefusal(true, 'criminal') === G.LINES.aid && G.aidRefusal(true, 'murderer') === G.LINES.aid, true, 'but not a grey or a red (owner, 2026-12-17)');
eq(G.aidRefusal(false, 'murderer'), null, 'a veteran may help anyone');
eq(G.LINES.aid.includes(G.RENOUNCE_LINE) && /twice/.test(G.LINES.aid), true, 'the refusal tells how to revoke the status (the prompt)');
const D = o => G.dealRefusal(Object.assign({ meGh: false, meNoto: 'innocent', themGh: false, themNoto: 'innocent' }, o));
eq(D({ meGh: true, themNoto: 'murderer' }), G.LINES.aid, 'a Greenhand may not trade or party with a red');
eq(D({ themGh: true, meNoto: 'criminal' }), G.LINES.aidThem, 'nor a grey ask a Greenhand to');
eq(D({ meGh: true, themGh: true }), null, 'two innocents deal freely');
eq(/5 hours/.test(G.LINES.welcome) && /Character page/.test(G.LINES.welcome) && G.LINES.welcome.length < 200, true, 'the welcome says how long and where to renounce, short enough for a phone');
eq(/Young|Trammel|Felucca|Britannia/.test(JSON.stringify(G.LINES) + G.TAG + G.RENOUNCE_LINE), false, 'only the game\'s own names in the text');
// a ghost is never carried across water (PL-08-01): a shrine on an island serves only that island's dead
const land = (x, y) => x > 0 && x < 40 && y > 0 && y < 10 && !(x > 30 && x < 33);   // a mainland and an island past a strait
const spots = [{ id: 'town', x: 5.5, y: 5.5 }, { id: 'isle', x: 35.5, y: 5.5 }];
const isles = G.islands(land, spots, 100);
eq([isles[0], isles[1] && isles[1].size > 0], [null, true], 'the big side is the mainland, the small one an island');
eq(G.sameLand(spots, isles, 28.5, 5.5).map(s => s.id), ['town'], 'a death on the mainland shore does not go to the island shrine that is nearer');
eq(G.sameLand(spots, isles, 37.5, 5.5).map(s => s.id), ['isle'], 'a death on the island stays on it');
eq([G.sameSide(isles, 28.5, 5.5, 6, 6), G.sameSide(isles, 28.5, 5.5, 35, 5)], [true, false], 'and a healer across the water is out of reach too');
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
