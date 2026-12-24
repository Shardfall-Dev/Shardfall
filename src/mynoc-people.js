/* ================= MYNOC PEOPLE (the mining town rebuild: residents, routines and services) =================
   The people of Mynoc, the Minoc-style mining town: one resident or keeper for each of its eighteen establishments, two mine
   crews, an ore carter, the caravan camp and a night watch on the ore road. This file only adds people and routines on top
   of town life (src/townlife.js): the same schedules, needs, navigator, tiers, death and save.
     · Positions bind to building roles (KBUILD role 'mynoc_weigh' …) and named anchors (ANN.anchors.well …) from the town
       layout. A role or anchor the map does not have falls back to an existing building or the town centre, so the town
       never breaks while its buildings are still being built.
     · Existing Mynoc people keep their names: actor ids are made from names and the save keys townsfolk by id. New people
       are additive, so an old save has no record for them and they start the day fresh. No save format change.
     · Places in a schedule: '@b:<role>' inside a building, '@d:<role>' just outside its door, '@a:<anchor>' a named spot.
     · ?mynocpeople=off leaves every new person out (for comparison and the performance check). */

const MYP = { on: typeof location === 'undefined' || !/[?&#]mynocpeople=off\b/.test(location.search + location.hash),
  people: [], events: { muster: 0, handovers: 0, loads: 0, weighed: 0, forged: 0, deliveries: 0, sets: 0, drills: 0, surveys: 0, repairs: 0, notices: 0 }, notices: [] };

/* ---------- the roster: [name, npc role, profession (schedule), home place, work place] ----------
   npc role: a shop or service role (its own shop, lessons or dialogue) or 'resident'. Home and work are schedule places. */
const MYP_ROSTER = [
  ['Jory, forge apprentice',      'resident',    'apprentice', '@b:mynoc_smith',    '@b:mynoc_smith'],
  ['Ansel, armourer',             'armourer',    'shop',       '@b:mynoc_armourer', '@b:mynoc_armourer'],
  ['Odo Harrow, town clerk',      'clerk',       'clerk',      '@b:mynoc_charter',  '@b:mynoc_charter'],
  ['Pim, courier',                'resident',    'courier',    '@b:cottage',        '@b:mynoc_bank'],
  ['Wat, stablehand',             'stable',      'stablehand', '@b:mynoc_stable',   '@a:stable_yard'],
  ['Lark, fiddler',               'musician',    'musician',   '@b:mynoc_music',    '@b:mynoc_music'],
  ['Hesk, butcher',               'butcher',     'butcher',    '@b:mynoc_butcher',  '@b:mynoc_butcher'],
  ['Dalla, outfitter',            'outfitter',   'outfitter',  '@b:mynoc_milepost', '@b:mynoc_milepost'],
  ['Brother Tam, orderly',        'resident',    'orderly',    '@b:mynoc_ward',     '@b:mynoc_ward'],
  ['Counsellor Imre Vane',        'counsellor',  'shop',       '@b:mynoc_petition', '@b:mynoc_petition'],
  ['Veteran Gorm Ashby',          'trainer',     'veteran',    '@b:mynoc_oath',     '@a:practice_yard'],
  ['Rook, recruit',               'resident',    'recruit',    '@b:mynoc_oath',     '@a:practice_yard'],
  ['Elsie, recruit',              'resident',    'recruit',    '@b:mynoc_oath',     '@a:practice_yard'],
  ['Sabine Coll, weighmaster',    'weighmaster', 'shop',       '@b:mynoc_weigh',    '@b:mynoc_weigh'],
  ['Marrok Dunn, shift boss',     'shiftboss',   'shiftboss',  '@b:mynoc_foreman',  '@b:mynoc_guild'],
  ['Tess Copperpot, tinker',      'tinker',      'tinker',     '@b:mynoc_tinker',   '@b:mynoc_tinker'],
  ['Oswin Marl, master builder',  'architect',   'shop',       '@b:mynoc_architect','@b:mynoc_architect'],
  ['Fen, surveyor',               'resident',    'surveyor',   '@b:cottage',        '@b:mynoc_architect'],
  ['Rurik, tanner',               'tanner',      'shop',       '@b:mynoc_tannery',  '@b:mynoc_tannery'],
  ['Bess Kettleby, publican',     'innkeeper',   'innkeeper',  '@b:mynoc_inn',      '@b:mynoc_inn'],
  ['Garth, ore carter',           'resident',    'carter',     '@b:cottage',        '@a:mining_camp'],
  ['Brannoc, miner',              'resident',    'crewA',      '@b:mynoc_bunkhouse','field'],
  ['Ilsa, miner',                 'resident',    'crewB',      '@b:mynoc_bunkhouse','field'],
  ['Cobb, miner',                 'resident',    'crewB',      '@b:mynoc_bunkhouse','field'],
  ['Wynn, miner',                 'resident',    'crewA',      '@b:mynoc_bunkhouse','field'],
  ['Foreman Hadley',              'resident',    'foreman',    '@b:mynoc_foreman',  '@b:mynoc_guild'],
  ['Mother Orla, caravan cook',   'resident',    'caravaner',  '@a:caravan_camp',   '@a:caravan_camp'],
  ['Dace, caravan hand',          'resident',    'caravaner',  '@a:caravan_camp',   '@a:caravan_camp'],
  ['Old Wenna',                   'resident',    'washer',     '@b:cottage',        '@a:monument']];
/* existing Mynoc people: same names (same ids and saves), new places and, for some, a new day */
const MYP_MOVE = {
  'Brega, forgemistress':  { work: '@a:outdoor_anvil', home: '@b:mynoc_smith', prof: 'forgemistress' },
  'Tollin, mine stores':   { home: '@b:mynoc_supply' },   // the layout moves the posts of Hobb, Tollin, Sister Ewe and the wardens (src/anniabreen.js genMynoc)
  'Durn, miner':           { prof: 'crewA', home: '@b:mynoc_bunkhouse' },
  'Kessa, miner':          { prof: 'crewB', home: '@b:mynoc_bunkhouse' },
  'Mabry, cook':           { prof: 'cook', home: '@b:mynoc_inn', work: '@a:inn_kitchen_door' },
  'Fennick, woodcutter':   { home: '@b:cottage' } };
/* two more wardens: one keeps the night watch at the south gate, one patrols; the warden posted on the ore road watches it by night too
   (the first Mynoc warden keeps the night watch at its own post, as in every town) */
const MYP_GUARDS = [['@a:gate_south', true], ['@a:monument', false]];
/* where an anchor falls back to while the layout has no such spot: [building role, 'door' | 'in', dx, dy] or a town spot */
const MYP_ANCHOR_FALLBACK = {
  monument: 'center', well: 'center', benches: 'center', noticeboard: ['mynoc_charter', 'door', 1.5, .5], caravan_camp: ['south', 0, 0], mining_camp: 'mine',
  mine_mouth: 'mine', cart_pulloff_mine: 'mine', cart_pulloff_forge: ['mynoc_smith', 'door', 3, 1.5], outdoor_anvil: 'anvil', slack_tub: ['mynoc_smith', 'door', -2, 1],
  practice_yard: ['mynoc_oath', 'door', 0, 3], stable_yard: ['mynoc_stable', 'door', 0, 2.5], stable_loading: ['mynoc_stable', 'door', 3, 2.5],
  butcher_yard: ['mynoc_butcher', 'door', 0, 1.5], gate_south: ['south', 0, -3], post_mine_road: 'mine',
  survey_1: ['mynoc_architect', 'door', 6, 3], survey_2: ['mynoc_architect', 'door', -6, 5], survey_3: ['mynoc_architect', 'door', 2, 9] };
/* a building role the layout does not have yet: the nearest existing stand-in */
const MYP_BLD_FALLBACK = { mynoc_armourer: 'mynoc_smith', mynoc_tinker: 'mynoc_smith', mynoc_weigh: 'mynoc_supply', mynoc_guild: 'mynoc_supply', mynoc_bunkhouse: 'cottage',
  mynoc_foreman: 'cottage', mynoc_inn: 'hall', mynoc_ward: 'center', mynoc_charter: 'mynoc_bank', mynoc_petition: 'mynoc_bank' };

/* ---------- schedules: [from, to, act, place] (src/world.js SIM.scheduleAt) ---------- */
Object.assign(LIFE_SCHED, {
  // two crews: A goes up at dawn, B at the 14:00 handover; both muster at the guild hall and sell their hauls to the weighmaster
  crewA:      [[21, 5, 'sleep', 'home'], [5, 5.5, 'home', 'home'], [5.5, 6, 'muster', '@b:mynoc_guild'], [6, 13.25, 'gather', 'field'], [13.25, 14.25, 'handover', '@a:mine_mouth'],
               [14.25, 15, 'trade', 'buyer'], [15, 19.5, 'social', '@b:mynoc_inn'], [19.5, 21, 'home', 'home']],
  crewB:      [[23.25, 8, 'sleep', 'home'], [8, 11, 'wander', 'market'], [11, 12.5, 'eat', 'hall'], [12.5, 13, 'home', 'home'], [13, 13.5, 'muster', '@b:mynoc_guild'],
               [13.5, 14.25, 'handover', '@a:mine_mouth'], [14.25, 21.5, 'gather', 'field'], [21.5, 22, 'trade', 'buyer'], [22, 23.25, 'social', '@b:mynoc_inn']],   // the town is quiet by 23:30
  shiftboss:  [[21.5, 4.75, 'sleep', 'home'], [4.75, 5.25, 'home', 'home'], [5.25, 6.25, 'muster', 'work'], [6.25, 12, 'work', 'work'], [12, 13, 'eat', 'hall'], [13, 14.5, 'muster', 'work'],
               [14.5, 17.5, 'work', 'work'], [17.5, 20, 'social', 'hall'], [20, 21.5, 'home', 'home']],
  foreman:    [[22, 5.5, 'sleep', 'home'], [5.5, 6.5, 'home', 'home'], [6.5, 9.25, 'work', 'work'], [9.25, 10, 'notice', '@a:noticeboard'], [10, 12, 'inspect', '@a:mine_mouth'],
               [12, 13, 'eat', 'hall'], [13, 17, 'work', 'work'], [17, 21.25, 'social', 'hall'], [21.25, 22, 'home', 'home']],
  // the ore run: camp → weigh house → forge yard, three times a day; the cart waits at the pull-offs between runs
  carter:     [[21, 5.5, 'sleep', 'home'], [5.5, 6, 'home', 'home'], [6, 7, 'cartload', 'work'], [7, 7.75, 'cartweigh', '@d:mynoc_weigh'], [7.75, 8.5, 'cartforge', '@a:cart_pulloff_forge'],
               [8.5, 10, 'cartwait', '@a:cart_pulloff_mine'], [10, 11, 'cartload', 'work'], [11, 11.75, 'cartweigh', '@d:mynoc_weigh'], [11.75, 12.5, 'cartforge', '@a:cart_pulloff_forge'],
               [12.5, 13.5, 'eat', 'hall'], [13.5, 15, 'cartwait', '@a:cart_pulloff_mine'], [15, 15.5, 'cartload', 'work'], [15.5, 16.25, 'cartweigh', '@d:mynoc_weigh'],
               [16.25, 17, 'cartforge', '@a:cart_pulloff_forge'], [17, 20, 'social', 'hall'], [20, 21, 'home', 'home']],
  courier:    [[22, 6, 'sleep', 'home'], [6, 7.25, 'home', 'home'], [7.25, 8, 'wait', '@d:mynoc_weigh'], [8, 8.5, 'deliver', 'work'], [8.5, 11, 'wander', 'market'],
               [11, 12, 'deliver', '@b:mynoc_charter'], [12, 13, 'eat', 'hall'], [13, 15.5, 'wander', 'market'], [15.5, 16.25, 'wait', '@d:mynoc_weigh'], [16.25, 16.75, 'deliver', 'work'],
               [16.75, 21.25, 'social', 'hall'], [21.25, 22, 'home', 'home']],
  forgemistress: [[22, 5.5, 'sleep', 'home'], [5.5, 6, 'home', 'home'], [6, 12, 'forge', 'work'], [12, 13, 'eat', 'hall'], [13, 17.5, 'forge', 'work'], [17.5, 20, 'social', 'hall'], [20, 22, 'home', 'home']],
  apprentice: [[22, 5, 'sleep', 'home'], [5, 5.75, 'home', 'home'], [5.75, 8.25, 'fetch', 'work'], [8.25, 9, 'unload', '@a:cart_pulloff_forge'], [9, 12, 'fetch', 'work'],
               [12, 13, 'eat', 'hall'], [13, 17.5, 'fetch', 'work'], [17.5, 21.25, 'social', 'hall'], [21.25, 22, 'home', 'home']],
  tinker:     [[22, 5.5, 'sleep', 'home'], [5.5, 6.5, 'home', 'home'], [6.5, 12, 'work', 'work'], [12, 13, 'eat', 'hall'], [13, 14, 'work', 'work'], [14, 14.5, 'parts', '@a:outdoor_anvil'],
               [14.5, 18, 'work', 'work'], [18, 20.5, 'social', 'hall'], [20.5, 22, 'home', 'home']],
  butcher:    [[21, 4.5, 'sleep', 'home'], [4.5, 5, 'home', 'home'], [5, 9.75, 'work', 'work'], [9.75, 10.5, 'deliver', '@a:inn_kitchen_door'], [10.5, 12, 'work', 'work'],
               [12, 13, 'eat', 'hall'], [13, 16, 'work', 'work'], [16, 17, 'work', '@a:butcher_yard'], [17, 20, 'social', 'hall'], [20, 21, 'home', 'home']],
  cook:       [[22.5, 6, 'sleep', 'home'], [6, 9.75, 'work', 'work'], [9.75, 10.5, 'receive', 'work'], [10.5, 14, 'work', 'work'], [14, 15.5, 'social', 'hall'], [15.5, 21.5, 'work', 'work'], [21.5, 22.5, 'home', 'home']],
  clerk:      [[22, 6.5, 'sleep', 'home'], [6.5, 7.5, 'home', 'home'], [7.5, 9, 'work', 'work'], [9, 9.25, 'notice', '@a:noticeboard'], [9.25, 12, 'work', 'work'], [12, 13, 'eat', 'hall'],
               [13, 16.5, 'work', 'work'], [16.5, 16.75, 'notice', '@a:noticeboard'], [16.75, 18, 'work', 'work'], [18, 20.5, 'social', 'hall'], [20.5, 22, 'home', 'home']],
  outfitter:  [[23, 6, 'sleep', 'home'], [6, 7, 'home', 'home'], [7, 12.5, 'work', 'work'], [12.5, 13.25, 'eat', 'work'], [13.25, 20, 'work', 'work'], [20, 22, 'social', 'hall'], [22, 23, 'home', 'home']],
  stablehand: [[21, 5, 'sleep', 'home'], [5, 6, 'feed', 'work'], [6, 7.75, 'work', 'work'], [7.75, 8.5, 'lead', '@a:stable_loading'], [8.5, 12, 'work', 'work'], [12, 13, 'eat', 'hall'],
               [13, 17, 'work', 'work'], [17, 18, 'feed', 'work'], [18, 20, 'social', 'hall'], [20, 21, 'home', 'home']],
  musician:   [[23.25, 8.5, 'sleep', 'home'], [8.5, 9.5, 'home', 'home'], [9.5, 12, 'wander', 'market'], [12, 13, 'eat', 'hall'], [13, 16, 'rehearse', 'work'], [16, 18.5, 'social', 'hall'],
               [18.5, 19, 'eat', 'hall'], [19, 22.5, 'perform', 'work'], [22.5, 23.25, 'social', 'hall']],
  veteran:    [[22, 5, 'sleep', 'home'], [5, 6, 'home', 'home'], [6, 8, 'work', '@b:mynoc_oath'], [8, 12, 'drill', 'work'], [12, 13, 'eat', 'hall'], [13, 15, 'work', '@b:mynoc_oath'],
               [15, 17.5, 'drill', 'work'], [17.5, 20.5, 'social', 'hall'], [20.5, 22, 'home', 'home']],
  recruit:    [[22, 5.5, 'sleep', 'home'], [5.5, 7.75, 'home', 'home'], [7.75, 12, 'drill', 'work'], [12, 13, 'eat', 'hall'], [13, 15, 'wander', 'market'], [15, 17.5, 'drill', 'work'],
               [17.5, 21, 'social', 'hall'], [21, 22, 'home', 'home']],
  surveyor:   [[22, 6, 'sleep', 'home'], [6, 7, 'home', 'home'], [7, 10, 'work', 'work'], [10, 10.6, 'survey', '@a:survey_1'], [10.6, 11.2, 'survey', '@a:survey_2'], [11.2, 12, 'survey', '@a:survey_3'],
               [12, 13, 'eat', 'hall'], [13, 17, 'work', 'work'], [17, 21.25, 'social', 'hall'], [21.25, 22, 'home', 'home']],
  orderly:    [[23, 7, 'sleep', 'home'], [7, 12, 'work', 'work'], [12, 13, 'eat', 'work'], [13, 15, 'tend', '@d:mynoc_ward'], [15, 19, 'work', 'work'], [19, 21, 'social', 'hall'], [21, 23, 'home', 'home']],
  washer:     [[21.5, 6.5, 'sleep', 'home'], [6.5, 7.5, 'home', 'home'], [7.5, 10, 'wash', '@a:well'], [10, 12, 'social', '@a:benches'], [12, 13, 'eat', 'hall'], [13, 15, 'wash', '@a:well'],
               [15, 18, 'social', '@a:monument'], [18, 21, 'social', 'hall'], [21, 21.5, 'home', 'home']],
  caravaner:  [[23, 6, 'sleep', 'home'], [6, 9, 'work', 'work'], [9, 12, 'wander', 'market'], [12, 13, 'eat', 'work'], [13, 18, 'work', 'work'], [18, 23, 'campfire', 'work']] });

/* acts that read as being at work (the wardrobe's work outfit and props) and their idle chatter */
const MYP_WORK_ACTS = { muster: 1, handover: 1, cartload: 1, cartweigh: 1, cartforge: 1, cartwait: 1, deliver: 1, forge: 1, fetch: 1, unload: 1, parts: 1, receive: 1, notice: 1,
  inspect: 1, feed: 1, lead: 1, rehearse: 1, perform: 1, drill: 1, survey: 1, tend: 1, campfire: 1, wait: 1, wash: 1 };
Object.assign(LIFE_LINES, {
  muster: ['Which face today, boss?', 'Crew\'s all here.'], handover: ['Your shift. The east face is wet.', 'Mind the third prop, it creaks.'], cartload: ['Steady… steady.', 'Full load today.'],
  cartweigh: ['Put her on the scale.', 'Weigh it fair, Sabine.'], cartforge: ['Ore for the forge!'], cartwait: ['Waiting on the next load.'], deliver: ['Delivery!', 'Signed for, mind.'],
  forge: ['Hot iron waits for no one.'], fetch: ['More stock, right away.'], unload: ['Bars off the cart.'], parts: ['Brought you the pins, Brega.'], receive: ['That\'ll be the butcher.'],
  notice: ['New notice up.'], inspect: ['Props look sound.'], feed: ['Easy, girl.'], lead: ['Come on, then.'], rehearse: ['From the top…'], perform: ['This one\'s for the night crew.'],
  drill: ['Guard up!', 'Again!'], mustercall: ['East face, the lot of you.', 'Mind the props in the north drift.', 'Full shift, no heroics.'], survey: ['Two rods and a span.'], tend: ['Clean linen, please.'], campfire: ['Pull up a log.', 'The road was long today.'], wait: ['Waiting on the weighing.'], wash: ['Ore dust gets into everything.', 'Hand me that pail.'],
  /* the fiddler's sets (mypDo 'perform' / 'rehearse'): a tune to a crowd, to an empty hall, and the rehearsal's stops; the server says the same (MP-04-02h) */
  tune: ['♪ The Deep Seam Reel ♪', '♪ Lamps Along the Ridge ♪', '♪ Copper and Coal ♪'], emptyhall: ['♪ …to an empty hall ♪'], again: ['♪ …no, again. ♪', '♪ From the top. ♪'] });
Object.assign(LIFE_COL, { apprentice: '#6a4a2a', courier: '#5a6a4a', carter: '#4a4a52', crewA: '#4a4a52', crewB: '#4a4a52', foreman: '#5a5a4a', recruit: '#6a3a2a', surveyor: '#5a5a6a',
  orderly: '#d8d0c0', caravaner: '#7a5a1a' });
LIFE_ITEM.crewA = LIFE_ITEM.crewB = 'ore';
Object.assign(LIFE_SHOP_ROLES, { armourer: 1, butcher: 1, outfitter: 1, tanner: 1, musician: 1, weighmaster: 1 });

/* ---------- shops, lessons and buying rates ---------- */
Object.assign(ANN_SHOPS, {
  armourer:    ['ringmail_tunic', 'ringmail_sleeves', 'ringmail_gloves', 'ringmail_leggings', 'chain_coif', 'chain_tunic', 'chain_leggings', 'plate_gorget', 'plate_chest', 'plate_arms',
                'plate_gauntlets', 'plate_leggings', 'bascinet', 'open_helm', 'closed_helm', 'plate_helm', 'buckler', 'metal_shield', 'kite_shield', 'repairkit'],
  butcher:     ['meat', 'cookedmeat', 'knife'],
  outfitter:   ['bedroll', 'kindling', 'blankmap', 'cloak', 'boots', 'shoes', 'knife', 'rod', 'hatchet', 'bandage', 'cookedmeat', 'cookedfish', 'lanternoil', 'vial'],
  tanner:      ['hide', 'strap', 'leather_cap', 'leather_gorget', 'leather_tunic', 'leather_sleeves', 'leather_gloves', 'leather_leggings', 'knife'],
  musician:    ['lute'],
  weighmaster: ['ironbar', 'tongs'] });
const MYP_SHOPS = ['armourer', 'butcher', 'outfitter', 'tanner', 'musician', 'weighmaster'];
/* what a keeper pays above the usual 40 %: the weigh house wants ore and bars, the tanner hides, the butcher meat */
const MYP_BUYS = { weighmaster: { ore: .6, ironbar: .55 }, tanner: { hide: .55, sinew: .5 }, butcher: { meat: .55 } };
function mypSellRate(role, id) { const r = MYP_BUYS[role]; return r && r[id] ? r[id] : .4; }
// Mynoc's trainer roles (armourer, musician, weighmaster, butcher, tanner) live in the rules' table, SK.TRAINERS in src/skills.js, so the server teaches the same; the shift boss gives no lessons: talking to him opens the shift board

/* ---------- places ---------- */
const mypZone = (x, y) => { const z = lifeZone(x, y); return z === 'mynoc' || z === 'mine'; };
function mypBld(role, k) {
  const all = KBUILD.filter(b => b.role === role && mypZone(b.cx, b.cy)); if (all.length) return all[(k || 0) % all.length];
  const fb = MYP_BLD_FALLBACK[role]; if (fb === 'hall') { const G = lifeTownGeo('mynoc'); return G.hall.b || null; } if (fb && fb !== 'center') return mypBld(fb, k);
  return null;
}
function mypAnchor(key) {
  const A = ANN.anchors && ANN.anchors[key]; if (A) return { x: A.x, y: A.y };
  const G = lifeTownGeo('mynoc'), fb = MYP_ANCHOR_FALLBACK[key] || 'center';
  if (fb === 'center') return { x: G.center.x, y: G.center.y };
  if (fb === 'mine') { const m = lifeMineMouth(G); return key === 'mining_camp' ? { x: m.x - 3, y: m.y + 4 } : key === 'post_mine_road' ? { x: m.x - 6, y: m.y + 7 } : m; }
  if (fb === 'anvil') { const s = STATIONS.find(s => s.k === 'anvil' && s.town === 'mynoc'); return s ? { x: s.x + .5, y: s.y + 1.4 } : { x: G.center.x, y: G.center.y }; }
  if (fb[0] === 'south') { const z = ANN.zones.find(z => z.id === 'mynoc'); return z ? { x: (z.x0 + z.x1) / 2 + fb[1], y: z.y1 - 4 + fb[2] } : { x: G.center.x, y: G.center.y }; }
  const b = mypBld(fb[0]); if (!b) return { x: G.center.x, y: G.center.y }; const o = lifeOutside(b); return { x: o.x + fb[2], y: o.y + fb[3] };
}
/* a schedule place of the '@' kind for this person (a free standable spot near it, so crowds spread out) */
function mypPlace(e, place) {
  const [kind, role, sub] = place.slice(1).split(':'), G = lifeTownGeo(e.life.town);
  let c, r = 1.6, bld = null;
  if (kind === 'a') { c = mypAnchor(role); r = role === 'practice_yard' || role === 'caravan_camp' || role === 'mining_camp' ? 2.6 : 1.4; }
  else { const b = bld = role === 'cottage' ? mypHomeBld(e) : mypBld(role); if (!b) c = role === 'mynoc_ward' ? { x: G.center.x + 1, y: G.center.y + 2 } : { x: G.center.x, y: G.center.y };
    else if (kind === 'd') { c = lifeOutside(b); if (sub === 'kitchen') c = { x: c.x + Math.min(3, b.w / 2 - .5), y: c.y }; r = 1; }
    else { const t = mypFreeTile(b, e); if (t) { c = t; r = .35; } else { c = { x: b.cx, y: b.cy }; r = Math.max(1, Math.min(b.w, b.h) / 2 - .9); } } }
  const p = lifeSpot(e, c, r); if (bld && kind === 'b') p.b = bld; return p;   // .b: the building (homes are checked against it)
}
/* a floor tile inside the building that is wholly clear of beds, counters and walls (never a pocket behind the furniture),
   spread by person: the clear tiles nearest the middle, taken in turn */
function mypFreeTile(b, e) {
  const free = b._free || (b._free = (() => { const out = []; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    let ok = true; for (const [ox, oy] of [[.2, .2], [.8, .2], [.2, .8], [.8, .8], [.5, .5]]) if (!canStand({ kind: 'npc' }, x + ox, y + oy)) { ok = false; break; }
    if (ok) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!canStand({ kind: 'npc' }, x + .5 + dx * .7, y + .5 + dy * .7)) continue; ok = 2; break; }   // and open to at least one side
    if (ok === 2) out.push({ x: x + .5, y: y + .5, d: Math.hypot(x + .5 - b.cx, y + .5 - b.cy) }); }
    const seen = mypReachIn(b); return (seen ? out.filter(t => seen.has(Math.floor(t.y) * 4096 + Math.floor(t.x))) : out).filter(t => !mypCutsDoor(b, t)).sort((p, q) => p.d - q.d); })());
  if (!free.length) return null; const k0 = (e.id * 7) % free.length;
  for (let k = 0; k < free.length; k++) { const t = free[(k0 + k) % free.length]; let near = 9;   // the first clear tile nobody else is heading for: a full room fills its seats, not one corner
    for (const o of LIFE.npcs) if (o !== e && !o.gone && o.life.goal && o.life.goal.x !== undefined) { const d = Math.hypot(o.life.goal.x - t.x, o.life.goal.y - t.y); if (d < near) near = d; }
    if (near > .9) return t; }
  return free[k0];
}
/* would the walker cut a slant through the doorway to this spot and stick on the door frame? The path search stops within 1.5
   tiles of its goal, so for a spot beside the door's column the last turn inside is smoothed away and the walker heads from the
   doorstep straight for the spot. A doorway is barely a body wide, so any slant misses it. Such spots are left out */
function mypCutsDoor(b, t) {
  const d = b.door; if (!d || !Number.isFinite(d.x)) return false; const dc = Math.floor(d.x); if (Math.abs(Math.floor(t.x) - dc) > 1) return false;
  const ox = dc + .5, oy = d.side === 'N' ? b.y - .5 : b.y + b.h + .5;
  for (const [jx, jy] of [[0, 0], [.35, 0], [-.35, 0], [0, .35], [0, -.35]]) if (Math.abs(t.x + jx - ox) * .5 / Math.max(.1, Math.abs(t.y + jy - oy)) > .12) return true;
  return false;
}
/* the floor tiles a walker can reach from the door: a flood from the tile inside it with the navigator's own step rule
   (navStatic, navCanStep), so beds, counters and a narrow doorway can never leave a home spot the walk cannot get to */
function mypReachIn(b) {
  const d = b.door; if (!d || !Number.isFinite(d.x)) return null; const sx = Math.floor(d.x), sy = d.side === 'N' ? b.y : b.y + b.h - 1;
  const inB = (x, y) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h, step = navCanStep({ doors: true });
  if (!navStatic(sx, sy)) return null; const seen = new Set([sy * 4096 + sx]), q = [[sx, sy]];
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of NDIR) { const nx = x + dx, ny = y + dy, k = ny * 4096 + nx;
    if (seen.has(k) || !inB(nx, ny) || !navStatic(nx, ny) || !step(x, y, nx, ny)) continue; seen.add(k); q.push([nx, ny]); } }
  return seen;
}
/* the evening and midday crowd: a Mynoc resident's "hall" is one of several places, chosen per person and per day, so the town spreads
   over the Copper Kettle, its porch, the square's benches and the Hollow Fiddle instead of piling into one room */
const MYP_HALLS = ['@b:mynoc_inn', '@b:mynoc_inn', '@a:inn_porch', '@a:benches', '@a:benches2', '@b:mynoc_music', '@a:well'];
function mypHall(e) {
  const day = WS && WS.clock.dayAt ? WS.clock.dayAt(GT) : 1, h = hourOfDay(), late = h >= 21 || h < 5;
  const i = ((e.id * 31 + day * 17) >>> 0) % MYP_HALLS.length, pl = late ? (i % 2 ? '@b:mynoc_music' : '@b:mynoc_inn') : MYP_HALLS[i];   // after nine the outdoor spots empty into the two halls
  return mypPlace(e, pl);
}
/* each person who lives in "a cottage" gets one, shared out in turn */
function mypHomeBld(e) {
  if (e.life && e.life.homeB) return e.life.homeB; const cs = KBUILD.filter(b => b.role === 'cottage' && mypZone(b.cx, b.cy)); if (!cs.length) return null;
  MYP.cot = (MYP.cot || 0) + 1; const b = cs[MYP.cot % cs.length]; if (e.life) e.life.homeB = b; return b;
}

/* ---------- population ---------- */
function mypPopulate(npc) {
  MYP.people.length = 0; MYP.cot = 0; if (!MYP.on || !LIFE.towns.mynoc) return;
  for (const r of MYP_SHOPS) if (SHOPS[r]) SHOPS[r] = SHOPS[r].filter(id => SF.ITEMS[id] && SF.PRICES[id] !== undefined);   // only goods the rules know
  const tmp = { id: 0, life: { town: 'mynoc' } };
  for (const [name, role, prof, homeP, workP] of MYP_ROSTER) {
    tmp.id++; tmp.life.homeB = null; const home = homeP[0] === '@' ? mypPlace(tmp, homeP) : lifeTownGeo('mynoc').center;
    const e = npc(role, name, home.x, home.y); e.town = 'mynoc'; e.life = { town: 'mynoc', homeB: tmp.life.homeB };
    const work = workP === 'field' ? { x: home.x, y: home.y } : workP[0] === '@' ? mypPlace(e, workP) : home;
    const hb = e.life.homeB; lifeAdopt(e, prof, 'mynoc', home, work); e.life.homeB = hb;
    if (!e.life.sched) e.life.sched = LIFE_SCHED.shop; MYP.people.push(e);
    if (prof === 'carter') Object.defineProperty(e, 'towing', { get() { const g = this.life && this.life.goal; return g && /^cart/.test(g.act) ? 'orecart' : null; } });   // the renderer draws the ore cart behind him (heaped while life.cart > 0)
  }
  for (const e of LIFE.npcs) { const m = e.town === 'mynoc' || (e.life && e.life.town === 'mynoc') ? MYP_MOVE[e.name] : null; if (!m || !e.life) continue; mypMove(e, m); }
  const road = ANN.anchors && ANN.anchors.post_mine_road; if (road) for (const e of ents) if (e.kind === 'npc' && e.role === 'guard' && e.town === 'mynoc' && Math.hypot(e.x - road.x, e.y - road.y) < 2) e.watchPost = { x: e.x, y: e.y };
  for (const [postP, night] of MYP_GUARDS) { const p = mypAnchor(postP.slice(3)), e = npc('guard', 'Mynoc warden', p.x, p.y); e.town = 'mynoc'; if (night) e.watchPost = { x: p.x, y: p.y }; }
  if (mypBld('mynoc_weigh') && ents.some(o => o.role === 'weighmaster')) LIFE_BUYERS.ore = ['weighmaster', 'miner'];
}
const mypReal = place => { const [k, r] = place.slice(1).split(':'); return k === 'a' ? !!(ANN.anchors && ANN.anchors[r]) || MYP_ANCHOR_FALLBACK[r] === 'anvil' : KBUILD.some(b => b.role === r && mypZone(b.cx, b.cy)); };
function mypMove(e, m) {   // only into places the map really has: until the new layout is in, everyone stays where they were
  const L = e.life; if (m.prof && LIFE_SCHED[m.prof]) { L.prof = m.prof; L.sched = LIFE_SCHED[m.prof]; }
  if (m.home && mypReal(m.home)) { const p = mypPlace(e, m.home); L.home = p; e.home = { x: p.x, y: p.y }; }
  if (m.work && mypReal(m.work)) { const p = mypPlace(e, m.work); L.work = p; }
}

/* ---------- the miners' haul: in Mynoc it goes to the mining camp, and the carter takes it on to the weigh house ---------- */
function mypBuyer(e) {
  const L = e.life; if (L.town !== 'mynoc' || LIFE_ITEM[L.prof] !== 'ore' || !mypHasCamp()) return null;
  const p = mypPlace(e, '@a:mining_camp'); return p;
}
const mypHasCamp = () => !!(ANN.anchors && ANN.anchors.mining_camp) && ents.some(o => o.life && o.life.prof === 'carter' && !o.gone && !o.npcDead);
function mypStockKey(e, item) { return item === 'ore' && e.life.town === 'mynoc' && mypHasCamp() ? 'camp' : null; }

/* the apprentice's two ends of a fetch (mypDo 'fetch'): the hearth's side and the rack at the forge's door; the server walks the
   same two (src/online.js onTownsfolkSource exports them, MP-04-02f). The hearth's side is the nearest open floor to the corner
   beyond the forge (the anvil stands right there), so the leg is walkable */
function mypFetchSpots() {
  const b = mypBld('mynoc_smith'), s = STATIONS.find(s => s.town === 'mynoc' && s.k === 'forge'); let hearth = null;
  if (s) { const x0 = s.x + 1.2, y0 = s.y + 1.2; let bd = 2.6;
    for (let dy = -2.5; dy <= 2.5; dy += .5) for (let dx = -2.5; dx <= 2.5; dx += .5) { const d = Math.hypot(dx, dy), x = x0 + dx, y = y0 + dy;
      if (d < bd && canStand({ kind: 'npc' }, x, y) && Math.hypot(x - s.x - .5, y - s.y - .5) > .9) { bd = d; hearth = { x, y }; } } }
  return { hearth, rack: b ? lifeOutside(b) : null };
}

/* ---------- doing the routine's acts once there (called from lifeDo; true = handled) ---------- */
function mypDo(e, g, dt) {
  const L = e.life, S = LIFE.stock.mynoc || (LIFE.stock.mynoc = {}), near = P && dist(e, P) < 16;
  switch (g.act) {
    case 'forge': {   // heat at the hearth, hammer at the anvil, quench at the tub: a loop the player can watch and stay to talk through
      if (GT < (L.stepAt || 0)) return true; L.cyc = ((L.cyc || 0) + 1) % 3; L.stepAt = GT + 7 + (L.cyc === 1 ? 5 : 0);
      const s = STATIONS.find(s => s.town === 'mynoc' && s.k === (L.cyc === 0 ? 'forge' : 'anvil')), p = L.cyc === 2 ? mypAnchor('slack_tub') : s ? { x: s.x + .5, y: s.y + 1.4 } : L.work;
      if (p && canStand(e, p.x, p.y) && Math.hypot(p.x - L.work.x, p.y - L.work.y) < 6) { g.x = p.x; g.y = p.y; lifeGo(e, g); }
      if (L.cyc === 1) { e.lunge = .001; sndAt('craft.smith', e, { gain: .45, key: 'mypforge' + e.id }); } else if (L.cyc === 0) sndAt('craft.smelt', e, { gain: .3, key: 'mypforge' + e.id });
      return true; }
    case 'fetch': {   // the apprentice carries stock between the rack (the forge's door) and the hearth
      if (GT < (L.stepAt || 0)) return true; L.stepAt = GT + 10 + (e.id % 4); L.leg = !L.leg; const f = mypFetchSpots();
      const p = L.leg ? f.hearth : f.rack; if (p && canStand(e, p.x, p.y)) { g.x = p.x; g.y = p.y; lifeGo(e, g); } return true; }
    case 'drill': {   // the veteran calls the drill; recruits swing at the targets
      if (GT < (L.stepAt || 0)) return true; L.stepAt = GT + 4 + (e.id % 3); e.lunge = .001; MYP.events.drills++;
      if (near && L.prof === 'veteran' && GT > (L.sayAt || 0)) { L.sayAt = GT + 18; say(e, pick(LIFE_LINES.drill)); } else if (near && L.prof === 'recruit' && (e.id + Math.floor(GT)) % 9 === 0) sndAt('swing.hammer', e, { gain: .3 }); return true; }
    case 'perform': case 'rehearse': {
      if (GT < (L.stepAt || 0)) return true; L.stepAt = GT + 20; MYP.events.sets++;
      if (near) { const aud = LIFE.npcs.filter(o => o !== e && !o.gone && o.life.doing === 'social' && dist(o, e) < 8).length; say(e, pick(g.act === 'perform' ? (aud ? LIFE_LINES.tune : LIFE_LINES.emptyhall) : LIFE_LINES.again)); }
      return true; }
    case 'muster': {
      if (GT < (L.stepAt || 0)) return true; L.stepAt = GT + 30;
      if (L.prof === 'shiftboss') { const crew = LIFE.npcs.filter(o => !o.gone && o.life.doing === 'muster' && o !== e && dist(o, e) < 8); if (crew.length) { MYP.events.muster++; if (near) say(e, pick(LIFE_LINES.mustercall)); } }
      return true; }
    case 'handover': { if (!L.handed || L.handed < GT - 600) { L.handed = GT; MYP.events.handovers++; simEmit('ShiftChanged', { actor: aidOf(e), crew: L.prof, x: e.x, y: e.y }); if (near) say(e, pick(LIFE_LINES.handover)); } return true; }
    case 'cartload': {   // the carter loads what the crews left at the camp
      const n = Math.min(S.camp || 0, 24); if (n > 0) { S.camp -= n; L.cart = (L.cart || 0) + n; MYP.events.loads++; } return true; }
    case 'cartweigh': {   // at the weigh house the load is recorded: the town's ore stores and a tally line
      if (!L.cart) return true; const n = L.cart; L.cart = 0; S.ore = (S.ore || 0) + n; MYP.events.weighed += n; mypNotice('Weigh House: ' + n + ' ore weighed in (' + SIM.fmtHour(hourOfDay()) + ').');
      simEmit('ItemTransferred', { actor: aidOf(e), item: 'ore', qty: n, detail: { to: 'mynoc weigh house' } }); const w = ents.find(o => o.role === 'weighmaster' && !o.gone); if (w && near) say(w, n + ' on the scale. Chalked.'); return true; }
    case 'cartforge': {   // and some of the weighed ore goes on to the forge yard
      if (L.forgedAt && GT - L.forgedAt < 600) return true; L.forgedAt = GT; const n = Math.min(S.ore || 0, 10); if (n > 0) { S.ore -= n; S.forge = (S.forge || 0) + n; MYP.events.forged += n; } return true; }
    case 'deliver': case 'receive': case 'parts': case 'notice': case 'lead': case 'feed': case 'survey': case 'tend': case 'inspect': case 'unload': case 'campfire': case 'wait': case 'cartwait': case 'wash': {
      if (L.didAct === g.key) return true; L.didAct = g.key; if (g.act === 'deliver' && L.prof === 'butcher') { MYP.events.deliveries++; simEmit('ItemTransferred', { actor: aidOf(e), item: 'meat', qty: 1, detail: { to: 'the Copper Kettle kitchen' } }); }
      if (g.act === 'notice' && L.prof === 'clerk') mypNotice(mypNews());
      if (g.act === 'survey') MYP.events.surveys++; if (near) say(e, pick(LIFE_LINES[g.act])); return true; }
  }
  return false;
}

/* ---------- the noticeboard: live lines from what happened in the world ---------- */
function mypNotice(t) { if (!t) return; MYP.notices.unshift({ t, at: GT }); MYP.notices.length = Math.min(MYP.notices.length, 6); MYP.events.notices++; }
function mypNews() {
  const S = LIFE.stock.mynoc || {}, lines = ['Ore stores at the Weigh House: ' + (S.ore || 0) + '.', 'Wanted: miners for the night crew. Ask the shift boss at Deepdelvers\' Hall.'];
  if (typeof AMB !== 'undefined' && AMB.raids) lines.push('Warning: raiders on the cart road. Travel with the merchant\'s guard.');
  const dead = typeof NPCD !== 'undefined' && NPCD.dead ? Object.keys(NPCD.dead).length : 0; if (dead) lines.push('Mourning: ' + dead + ' townsfolk lost this week.');
  return lines[(MYP.events.notices + Math.floor(GT / 600)) % lines.length];
}

/* ---------- talking: the clerk, the counsellor, the builder and the shift boss have something to say (true = handled) ---------- */
const MYP_DIRS = [['the bank', 'mynoc_bank', 'banker'], ['the healer', 'mynoc_ward', 'healer'], ['the forge', 'mynoc_smith', 'smith'], ['the Weigh House', 'mynoc_weigh', 'weighmaster'],
  ['mining supplies', 'mynoc_supply', 'miner'], ['the tavern', 'mynoc_inn', 'innkeeper'], ['the armourer', 'mynoc_armourer', 'armourer'], ['the miners\' guild', 'mynoc_guild', 'shiftboss'],
  ['the outfitter', 'mynoc_milepost', 'outfitter'], ['the stable', 'mynoc_stable', 'stable']];
function mypDirection(dx, dy) {   // compass from the world grid: north is -y on the map (the isometric view turns it, so use the map's north)
  const a = Math.atan2(-dy, dx) * 180 / Math.PI, k = Math.round(((a + 360) % 360) / 45) % 8; return ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'][k];
}
function mypWhere(label, role, npcRole) {
  const b = mypBld(role), o = b ? lifeOutside(b) : null, n = !o && npcRole ? ents.find(x => x.kind === 'npc' && x.role === npcRole && x.town === 'mynoc') : null, t = o || n;
  if (!t) return null; const d = Math.hypot(t.x - P.x, t.y - P.y); return d < 4 ? `${label} is right here` : `${label} is ${Math.round(d)} paces ${mypDirection(t.x - P.x, t.y - P.y)}`;
}
function mypTalk(n) {
  if (!n.life || n.life.town !== 'mynoc' || P.ghost) return false; const L = n.life, atWork = L.work && Math.hypot(n.x - L.work.x, n.y - L.work.y) < 3.5;
  if (L.doing === 'sleep') return false;
  switch (n.role) {
    case 'counsellor': {
      const seen = L.mem.knows('talked with', aidOf(P)); L.mem.note(GT, 'talked with', aidOf(P), null, 600);
      if (!seen) say(n, 'Welcome to Mynoc. Ask me anything: where to sleep, where to sell, where the work is.');
      const lines = MYP_DIRS.map(d => mypWhere(...d)).filter(Boolean); log('Counsellor Imre Vane: ' + lines.slice(0, 5).join('; ') + '.', '#ffe08a'); if (lines.length > 5) log(lines.slice(5).join('; ') + '.', '#ffe08a');
      log(sv('mining') < 30 ? '“The shift boss at Deepdelvers\' Hall takes on anyone with a pick. Tollin sells them.”' : '“The Weigh House pays best for ore. Sabine chalks every load.”', '#ffe08a'); return true; }
    case 'clerk': { say(n, atWork ? 'Notices are on the board outside.' : 'Charter Hall business is for the hall.'); const ns = MYP.notices.length ? MYP.notices : [{ t: mypNews() }]; for (const x of ns.slice(0, 3)) log('Notice: ' + x.t, '#d8c89a'); return true; }
    case 'architect': if (typeof hoArchitect === 'function' && hoArchitect(n)) return true; say(n,   // MP-08h-08: deeds offline (src/housing-offline.js)
       pick(['Mynoc stone is slate and granite. Lime mortar, mind, the frost eats anything else.', 'Every roof here carries snow off the ridge. Steep pitch, heavy truss.', 'The old hall on the ore road? Built on bedrock. It will outlast us all.'])); return true;
    case 'shiftboss': { if (!atWork) return false; const S = LIFE.stock.mynoc || {}, crews = LIFE.npcs.filter(o => !o.gone && o.life.town === 'mynoc' && LIFE_ITEM[o.life.prof] === 'ore');
      const up = crews.filter(o => o.life.doing === 'gather').length; say(n, 'Deepdelvers\' Hall. ' + up + ' of ' + crews.length + ' on the faces right now.');
      log('Shift board: crew A 06:00–14:00, crew B 14:00–21:30. Ore weighed in town: ' + (S.ore || 0) + ', at the camp: ' + (S.camp || 0) + ', at the forge: ' + (S.forge || 0) + '.', '#d8c89a');
      const g = typeof gq === 'function' ? gq('M1') : null; log(g && g.s === 'done' ? '“You passed Dena\'s test at the Quay. Good. Work any face you like.”' : '“The guild\'s first test is set by Dena, the assaymaster at Saltmarsh Quay. Pass it and come back.”', '#ffe08a'); return true; }
  }
  return false;
}

/* ---------- paid repairs at a keeper who works a craft (SF.NPC_REPAIR, src/equipment.js: armourers and smiths, tailors and
   tanners, fletchers and bowyers, carpenters; no repair skill needed, the keeper is a master). Gold sinks, 2026-12-12. ---------- */
function mypRepairCost(it) { return SF.npcRepairCost(it); }
function mypRepairable(role) { const out = []; const add = it => { if (it && it.cond !== undefined && it.cond < (it.maxc ?? 100) && SF.npcRepairs(role, it)) out.push(it); };
  for (const s of SF.EQ.SLOT_IDS) add(P.equip[s]); for (const it of P.pack.items) add(it); return out; }
function mypRepairRows() {
  const n = P.talkTo, list = n ? mypRepairable(n.role) : []; if (!list.length) return '<p class="note">Nothing of yours needs this keeper\'s hand.</p>';
  return list.map(it => `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))} <span class="note">${it.cond}/${it.maxc ?? 100}</span></span><span class="v">${mypRepairCost(it)} gp</span>${btn('nrepair', 'Repair', { u: it.uid })}</div>`).join('');
}
function mypRepair(d) {
  const n = P.talkTo; if (!n || !SF.NPC_REPAIR.roles[n.role] || dist(n, P) > 4) return;
  const it = mypRepairable(n.role).find(x => x.uid === +d.u); if (!it) return;
  const cost = mypRepairCost(it); if (SF.count(P.pack, 'gold') < cost) return log('You cannot afford that repair.', '#ffb070');
  const r = SF.EQ.repairItem(P, { uid: it.uid, skill: SF.NPC_REPAIR.skill, rng: R }); if (!r.ok) return log(r.reason || 'That cannot be repaired.', '#ffb070');
  SF.removeQty(P.pack, 'gold', cost); MYP.events.repairs++; snd('craft.smith'); log(`${n.name.split(',')[0]} repairs it to ${r.maxc}/${r.maxc} for ${cost} gold.` + (r.lost ? ` The maximum drops by ${r.lost}.` : ''), '#7ee08a'); save();
}

/* ---------- developer panel line and inspection ---------- */
function mypDev() {
  const S = LIFE.stock.mynoc || {}, E = MYP.events;
  return `mynoc people: ${MYP.people.filter(e => !e.gone).length} · ore camp ${S.camp || 0} / weighed ${S.ore || 0} / forge ${S.forge || 0} · loads ${E.loads}, handovers ${E.handovers}, deliveries ${E.deliveries}, sets ${E.sets}, repairs ${E.repairs}`;
}
