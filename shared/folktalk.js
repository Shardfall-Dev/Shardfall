/* Townsfolk small talk (SF_FOLKTALK, 2026-12-23, docs/design/TOWN_DAYS.md): what the people of the towns say to each other and to
   whoever walks by, chosen for the hour, the sky over the town and what the town has just seen (a beast at the gate, a crime in
   the street). One pure file shared by the game (build.sh puts it into the page; src/townlife.js asks it) and the server
   (server/src/world/townsfolk.ts). No clock, dice or world of its own: the caller gives the context and a number to choose by, so
   the same context and number give the same words on a page and on the server.
     · line(ctx, n): a remark for what the speaker is doing, or '' (the caller then says one of its old lines, so those stay in
       the mix);
     · exchange(ctx, n): at a meal or the evening's gathering, a remark and what the neighbour answers, or null;
     · greet(ctx, n): a word to a character passing close by someone out in the street, at home or at work;
     · rainCry(n, inn): said once by someone leaving the street for a roof as the rain begins (inn: that roof is an inn or a hall);
     · RAIN_OUT: the acts that are left for a roof when it is wet over the town, if their place is in the open: a stroll, a wander
       about the market, a meal or an evening on the benches. Work is never left, so nobody anyone needs goes missing;
     · rainStep(t, sky, now) / inRain(t, now, h): a town's rain clock. t is a record with rainFrom and rainTo; people leave a few
       seconds apart (h spreads them over SCATTER_S) and come out again once it has been dry for DRY_S;
     · fresh(t, ask, n): ask(n), asked again with other numbers if the town has just heard that line, so two people side by side
       never say the same thing (t.said, the town's last few);
     · sayFor(line): the seconds a line stays overhead, longer for a longer one;
     · NEWS_S: how long a fright or a crime stays the talk of the town.
   ctx: { act, hour, sky ('' | 'rain' | 'storm' | 'fog' | 'snow'), town, news ('' | 'beast' | 'crime'), roof (true: indoors) }.
   Only the game's own names. Nothing here changes a rule: it is words. */
(function (root, factory) {
  const T = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = T; else root.SF_FOLKTALK = T;
})(this, function () {
  'use strict';
  const VERSION = '1';
  const NEWS_S = 600;             // two game hours at the usual clock
  const SKY_MIN = .3;             // weather weaker than this is not worth a word (shared/weather.js wet())
  const RAIN_OUT = { wander: 1, stroll: 1, eat: 1, social: 1 };
  const SCATTER_S = 15;           // they leave the street one by one within this long, not all in one step
  const DRY_S = 120;              // dry for this long before anyone comes out again (two wet fronts in a row have a lull between them)
  const GREET_ACTS = { wander: 1, stroll: 1, home: 1, work: 1 };
  const TALK_ACTS = { social: 1, eat: 1 };

  /* the part of the day an hour falls in */
  function part(hour) {
    const h = ((hour % 24) + 24) % 24;
    return h < 5 ? 'night' : h < 8 ? 'dawn' : h < 11.5 ? 'morning' : h < 13.5 ? 'noon' : h < 17.5 ? 'afternoon' : h < 22 ? 'evening' : 'night';
  }
  /* what the sky is worth a word about, from a shared/weather.js at() result (or null in a sealed pocket) */
  function sky(w) {
    if (!w || !(w.i >= SKY_MIN)) return '';
    return w.kind === 'rain' || w.kind === 'storm' || w.kind === 'fog' || w.kind === 'snow' ? w.kind : '';
  }
  const wet = s => s === 'rain' || s === 'storm';

  const GREET = {
    dawn: ['Up early, traveller.', 'Morning. The bread is not even out yet.', 'Early start? Good luck to you.'],
    morning: ['Good morning.', 'Morning to you.', 'Fine morning for it.', 'Off to market?'],
    noon: ['Good day.', 'Day to you.', 'Have you eaten? The inn has stew on.'],
    afternoon: ['Good day to you.', 'Afternoon.', 'Mind how you go.'],
    evening: ['Good evening.', 'Evening, friend.', 'The inn is filling up, if you want company.'],
    night: ['Late to be out.', 'Keep to the lamps at this hour.', 'Good night to you.']
  };
  const GREET_SKY = {
    rain: ['Wet day for it.', 'Get under a roof, you will catch your death.', 'This rain has no end.'],
    storm: ['Did you hear that thunder?', 'Not a day to be on the road.', 'Inside, friend, before the next flash.'],
    fog: ['Can hardly see my own door.', 'Mind the quay in this fog.', 'Thick as wool out here.'],
    snow: ['Cold enough for you?', 'Snow again. Keep your cloak shut.', 'Mind the ice by the well.']
  };
  const GREET_NEWS = {
    beast: ['Careful. Something came close to town just now.', 'Did you see it? Right by the houses!', 'Stay near the guards a while.'],
    crime: ['There was trouble in the street just now.', 'Keep a hand on your purse today.', 'The guards were called. Did you see who it was?']
  };

  /* remarks by what the speaker is doing and the part of the day */
  const SAID = {
    social: {
      afternoon: ['Work is done. That is the best part of the day.', 'Who is buying the first round?', 'Sit, sit. The day was long enough.'],
      evening: ['Another round over here!', 'To Lord Scottish, and a mild winter!', 'Give us a song, someone!', 'I could sit by this fire till morning.', 'Last one, then home. I mean it this time.'],
      night: ['Is that the hour? My bed is calling.', 'One more tale and then home.']
    },
    eat: {
      dawn: ['Porridge again. I am not complaining.', 'Eat up, the day will not wait.'],
      noon: ['Best stew this side of the river.', 'Save me a heel of that loaf.', 'Back to it after this, worse luck.'],
      evening: ['A hot supper mends most days.', 'Is there any of the pie left?']
    },
    wander: {
      morning: ['The stalls are full this morning.', 'First come gets the best fish.'],
      afternoon: ['Prices are up again, I swear it.', 'I only came out for thread.']
    },
    stroll: {
      morning: ['A turn about the square does a body good.', 'The bakers have been at it since dawn.'],
      afternoon: ['Nowhere to be till supper.', 'The light is lovely on the river now.'],
      evening: ['The lamps are lit. Time to turn in soon.']
    },
    home: {
      dawn: ['Where did I leave my boots?', 'Up already and nothing done.'],
      evening: ['Bolt the door after you.', 'A quiet night in for me.'],
      night: ['Candles out soon.']
    },
    work: {
      morning: ['Plenty to do before noon.'],
      afternoon: ['Nearly done for the day.', 'My back will remember this one.']
    }
  };
  const SAID_SKY = {
    rain: { roof: ['Listen to it come down.', 'I am not going out in that.', 'The roof is holding, thank the mason.'], open: ['I am soaked through.', 'Run for it!'] },
    storm: { roof: ['That one was close!', 'Pity anyone at sea tonight.', 'The shutters are rattling.'], open: ['Inside, inside!', 'That thunder shook my teeth.'] },
    fog: { roof: ['You cannot see the street from the door.', 'The boats will stay in today.'], open: ['Is that you? I cannot see a thing.', 'Mind the edge of the quay.'] },
    snow: { roof: ['Put another log on.', 'Snow on the sill again.'], open: ['My fingers have gone numb.', 'It is settling on the roofs.'] }
  };
  const SAID_NEWS = {
    beast: ['My heart is still going. Did you see the size of it?', 'The guards should walk the edge of town more often.', 'I am not going past the last house today.', 'It came right up to the houses, bold as you like.'],
    crime: ['In broad view of everyone! The nerve.', 'I hope the guards caught them.', 'You are not safe in your own street these days.', 'I saw it all. Well, most of it.']
  };

  /* a remark and its answer, at a meal or the evening's gathering */
  const PAIRS = {
    any: [
      ['Did you hear about the wolves on the cart road?', 'Tobin lost half a load to worse than wolves.'],
      ['Trade is slow this week.', 'It picks up when the ships come in.'],
      ['Ore prices are up, they say.', 'Good for Mynoc, bad for my purse.'],
      ['How is the family?', 'Loud. Hungry. Well enough.'],
      ['They say the crypts at the cemetery are stirring again.', 'I never walk that way after dark.'],
      ['Seen any of those adventurers about?', 'Three went out this morning. Two came back.'],
      ['My roof is leaking again.', 'Ask the carpenter. And pay him this time.'],
      ['Is it true you can sail all the way to Brackenwold?', 'If you can stand the ferry, aye.']
    ],
    noon: [
      ['Pass the bread.', 'Pass the salt first.'],
      ['Back to work after this.', 'Do not remind me.'],
      ['What is in the pot today?', 'Best not to ask. It is hot.']
    ],
    evening: [
      ['To the king!', 'To Lord Scottish!'],
      ['Give us a song!', 'Not till my cup is full.'],
      ['Whose round is it?', 'Yours. It is always yours.'],
      ['They say there is gold under Hollowdeep.', 'And teeth. Mostly teeth.'],
      ['Crown or Pact, which do you favour?', 'Whichever keeps the road open.'],
      ['One more?', 'One more. Then I am for my bed.'],
      ['I heard a bell ring out at sea last night.', 'That is no bell you want to answer.'],
      ['Cold out tonight.', 'Then stay by the fire and stop letting the draught in.']
    ],
    rain: [
      ['Half the town is in here to get out of the wet.', 'Good for the innkeeper, then.'],
      ['Is it still raining?', 'Stick your head out and see.']
    ],
    storm: [
      ['Hear that thunder?', 'I felt it in my cup.'],
      ['No ships tonight.', 'None with sense, anyway.']
    ],
    snow: [
      ['The well will freeze at this rate.', 'Then we drink ale. A hard winter.']
    ],
    fog: [
      ['I walked past my own door twice in this fog.', 'I believe you. I saw you do it.']
    ],
    beast: [
      ['Did you see it? Right by the houses!', 'I saw you run, that is what I saw.'],
      ['Something came out of the wilds today.', 'The guards saw it off. This time.']
    ],
    crime: [
      ['Somebody cried for the guards today.', 'About time they earned their pay.'],
      ['A thief, in our street!', 'Count your spoons when you get home.']
    ]
  };
  const RAIN_CRY = ['Here it comes. Under a roof, quick!', 'Not standing out in this.', 'And I left my hood at home.'];
  const RAIN_CRY_INN = ['Rain! I am for the inn.', 'To the fire, before we drown.', 'Well, that settles it. The inn.'];

  const pickOf = (l, n) => l && l.length ? l[((n % l.length) + l.length) % l.length] : '';
  /* a town with no harbour does not talk of its quay */
  const INLAND = { mynoc: 1 }, SHORE = /\b(quay|boats|river)\b/;
  const pickIn = (ctx, l, n) => pickOf(l && INLAND[ctx.town] ? l.filter(s => !SHORE.test(s)) : l, n);
  const mix = n => { let h = (n | 0) ^ 0x5bd1e995; h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return (h ^ h >>> 15) >>> 0; };

  /* a remark for what the speaker is doing, or '' (say one of the old lines) */
  function line(ctx, n) {
    const h = mix(n), r = h % 100, k = h >>> 8;
    if (ctx.news && SAID_NEWS[ctx.news] && r < 35) return pickOf(SAID_NEWS[ctx.news], k);
    if (ctx.sky && SAID_SKY[ctx.sky] && r < 60) return pickIn(ctx, SAID_SKY[ctx.sky][ctx.roof ? 'roof' : 'open'], k);
    const byAct = SAID[ctx.act], l = byAct && byAct[part(ctx.hour)];
    return l && r < 85 ? pickIn(ctx, l, k) : '';
  }
  /* a remark and its answer at a meal or the evening's gathering, or null (a single remark then) */
  function exchange(ctx, n) {
    if (!TALK_ACTS[ctx.act]) return null;
    const h = mix(n ^ 0x1234567), r = h % 100, k = h >>> 8;
    if (r >= 55) return null;
    if (ctx.news && PAIRS[ctx.news] && r < 15) return pickOf(PAIRS[ctx.news], k);
    if (ctx.sky && PAIRS[ctx.sky] && r < 28) return pickOf(PAIRS[ctx.sky], k);
    const p = part(ctx.hour), own = ctx.act === 'eat' && p !== 'evening' ? PAIRS.noon : p === 'evening' || p === 'night' ? PAIRS.evening : null;
    return own && r < 44 ? pickOf(own, k) : pickOf(PAIRS.any, k);
  }
  /* a word to a character passing close by */
  function greet(ctx, n) {
    const h = mix(n ^ 0x7654321), r = h % 100, k = h >>> 8;
    if (ctx.news && GREET_NEWS[ctx.news] && r < 40) return pickOf(GREET_NEWS[ctx.news], k);
    if (ctx.sky && GREET_SKY[ctx.sky] && r < 70 && !(ctx.roof && wet(ctx.sky) && r < 20)) return pickIn(ctx, GREET_SKY[ctx.sky], k);
    return pickOf(GREET[part(ctx.hour)], k);
  }
  const rainCry = (n, inn) => pickOf(inn ? RAIN_CRY.concat(RAIN_CRY_INN) : RAIN_CRY, mix(n) >>> 8);
  function rainStep(t, s, now) { if (!wet(s)) return; if (!(now < t.rainTo)) t.rainFrom = now; t.rainTo = now + DRY_S; }
  const inRain = (t, now, h) => now < t.rainTo && now >= t.rainFrom + ((h % SCATTER_S) + SCATTER_S) % SCATTER_S;
  /* a line nobody in this town has said among its last few: ask(n) with other numbers until it is new (t.said keeps them) */
  function fresh(t, ask, n) {
    const said = t.said || (t.said = []); let l = null;
    for (let k = 0; k < 6; k++) { l = ask(n + k * 7919); const s = Array.isArray(l) ? l[0] : l; if (!s || said.indexOf(s) < 0) break; }
    const s = Array.isArray(l) ? l[0] : l; if (s) { said.push(s); if (said.length > 8) said.shift(); }
    return l;
  }
  const sayFor = l => Math.max(3, Math.min(6, 1.4 + String(l).length * .07));
  /* every line there is (tests: length, names) */
  function all() {
    const out = []; const walk = v => { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    [GREET, GREET_SKY, GREET_NEWS, SAID, SAID_SKY, SAID_NEWS, PAIRS, RAIN_CRY, RAIN_CRY_INN].forEach(walk); return out;
  }

  return { VERSION, NEWS_S, SKY_MIN, RAIN_OUT, SCATTER_S, DRY_S, GREET_ACTS, TALK_ACTS, part, sky, wet, line, exchange, greet, rainCry, rainStep, inRain, fresh, sayFor, all };
});
