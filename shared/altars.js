/* Anniabreen blood altars (SBX-10, SF_ALTARS): ruined altars in the wild land where a rite, once woken, calls ever harder waves of
   existing creatures and at last a boss: an existing creature scaled up, tinted and given the boss flag, like the dungeon bosses.
   Design: docs/design/BLOOD_ALTARS.md. One pure file (no DOM, no network, no clock of its own) shared by the game (build.sh puts it into
   the page; src/altars.js runs it offline) and the server (server/src/world/altars.ts runs it online), so both make the same choices
   from the same inputs:
     · four altars at fixed places (SITES), one for each kind of wild land, all beyond Abeerdoom's starter grounds and away from roads,
       camps, forts and dungeon mouths (tests/server/unit/altars.test.ts and tests/world-smoke/altars.py check the ground);
     · idle → a living character steps onto the altar stones (CFG.wakeR) → the rite: four stages, each with its own creature, a number
       of kills to make and how many may be alive at once, both growing stage by stage; any death of the rite's creatures counts,
       whoever dealt it (group play: a party, a rival, a pet, a guard);
     · after the fourth stage the boss rises on the altar (CFG.bossAfter seconds later); its death cools the altar for CFG.cool seconds;
     · nobody living within CFG.holdR for CFG.leave seconds: the rite fails, its creatures melt back into the wild, the altar is idle;
     · the creatures and the boss are ordinary creatures with their species' loot (the boss's own table): full loot, open to all.
   Nothing of a rite is saved (offline or online): a reload or a restart finds every altar idle. Our own names throughout (the idea is
   from after the era; the owner's call 2026-12-13: post-era ideas under our own names). */
(function (root, factory) {
  const A = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else root.SF_ALTARS = A;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const AL = { VERSION: '1.0.0' };
  /* FNV-1a 32-bit (as SF_ROADLIFE.hash) */
  const hash = s => { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
  const unit = s => hash(s) / 4294967296;
  AL.hash = hash; AL.unit = unit;

  /* wakeR: a living character this near the altar's middle wakes it; holdR / leave: the rite fails after `leave` seconds with nobody
     living this near; ring: where its creatures come out (metres from the middle); every: seconds between two of them; bossAfter:
     seconds from the last stage's last kill to the boss; cool: seconds the altar sleeps after its boss falls; tellR: who is told
     (messages, the altar's state online); stateEvery: seconds between two state notes online to those in view */
  AL.CFG = { wakeR: 3.5, holdR: 36, leave: 90, ring: [7, 12], every: 3, bossAfter: 6, cool: 3600, tellR: 40, stateEvery: 5 };

  /* stages: [creature, kills to make, alive at once]. Existing creatures only (the encounters' far-band beasts). */
  AL.SITES = [
    { id: 'thorn', n: 'the Thornheart Altar', kind: 'forest', x: 1032.5, y: 696.5,
      stages: [['timber_wolf', 8, 3], ['dire_wolf', 8, 3], ['orc', 6, 4], ['troll', 3, 2]], boss: 'altar_thornback' },
    { id: 'cairn', n: 'the Cairnwatch Altar', kind: 'mountain', x: 1848.5, y: 312.5,
      stages: [['grey_wolf', 8, 3], ['harpy', 8, 4], ['troll', 4, 3], ['ettin', 3, 2]], boss: 'altar_cairnking' },
    { id: 'drowned', n: 'the Drowned Altar', kind: 'swamp', x: 936.5, y: 1416.5,
      stages: [['spider', 8, 3], ['ratman', 8, 4], ['lizardman', 6, 4], ['giant_serpent', 3, 2]], boss: 'altar_mirewarden' },
    { id: 'barrow', n: 'the Red Barrow Altar', kind: 'plains', x: 1992.5, y: 1440.5,
      stages: [['hound', 8, 3], ['grey_wolf', 8, 4], ['orc', 6, 4], ['ogre', 3, 2]], boss: 'altar_grudmaw' }];
  AL.byId = id => AL.SITES.find(s => s.id === id) || null;

  /* the bosses: an existing creature (base) scaled up, tinted (a colour through its sheet's mask) and given the boss flag. mon is laid
     over a copy of the base's MON entry by the game (src/altars.js altSpecies); damage is written already doubled like every MON entry
     (_x2). Numbers sit above the camps' chiefs and under the dungeon bosses (the Hollow Mother 700, the Gilded Wyrm 900). */
  AL.BOSSES = {
    altar_thornback: { base: 'troll', tint: '#6a1e1a', mon: { n: 'Thornback, troll of the altar', size: 2.4, h: 165, artScale: 1.75, hp: 520, atk: 84, def: 76, dmg: [40, 54], reach: 2.1, speed: 3.4, aggro: 12, leash: 18,
      armor: 38, diff: 92, boss: 1, aoe: 2.4, aoeSnd: 'combat.warn', fallLine: 'Thornback crashes down across the altar stones. The thorns around it wither.',
      loot: { gold: [260, 420], hide_spined: [2, 5], ore_verite: [1, 3] }, rare: [['ring', .45], ['bracelet', .35], ['battleaxe', .3], ['ore_valorite', .06]], _x2: 1 } },
    altar_cairnking: { base: 'ettin', tint: '#5a5048', mon: { n: 'the Cairn King', size: 2.6, h: 180, artScale: 1.95, hp: 600, atk: 86, def: 78, dmg: [42, 58], reach: 2.2, speed: 3.2, aggro: 12, leash: 18,
      armor: 42, diff: 94, boss: 1, aoe: 2.6, aoeSnd: 'combat.warn', fallLine: 'Both heads of the Cairn King fall silent. The cairns stop humming.',
      loot: { gold: [300, 480], ore_agapite: [2, 4], ore_verite: [1, 3] }, rare: [['necklace', .45], ['ring', .35], ['plate_helm', .25], ['ore_valorite', .08]], _x2: 1 } },
    altar_mirewarden: { base: 'lizardman', tint: '#2e5a3a', mon: { n: 'the Mire Warden', size: 1.7, h: 140, artScale: 1.6, hp: 480, atk: 84, def: 78, dmg: [34, 48], reach: 2, speed: 3.9, aggro: 12, leash: 18,
      armor: 34, diff: 90, boss: 1, poison: [3, .35], fallLine: 'The Mire Warden sinks into the black water round the altar and does not rise.',
      loot: { gold: [240, 400], hide_horned: [2, 4], marshroot: [3, 6] }, rare: [['bracelet', .45], ['ring', .35], ['spear', .3], ['ore_valorite', .05]], _x2: 1 } },
    altar_grudmaw: { base: 'ogre', tint: '#8a2418', mon: { n: 'Grudmaw the Red', size: 2.4, h: 180, artScale: 1.85, hp: 560, atk: 88, def: 78, dmg: [40, 56], reach: 2.1, speed: 3.4, aggro: 12, leash: 18,
      armor: 36, diff: 93, boss: 1, aoe: 2.4, aoeSnd: 'combat.warn', fallLine: 'Grudmaw the Red topples over the barrow stones. The red light goes out of them.',
      loot: { gold: [280, 460], ore_golden: [2, 4], ore_verite: [1, 2] }, rare: [['necklace', .45], ['bracelet', .35], ['hammer', .25], ['ore_valorite', .06]], _x2: 1 } } };
  /* every creature an altar can call (the server's alt:<type> spawners, src/online.js onAltarSpawners) */
  AL.types = () => { const s = new Set(); for (const S of AL.SITES) { for (const g of S.stages) s.add(g[0]); s.add(S.boss); } return [...s].sort(); };

  AL.LINES = {
    wake: n => `The stones of ${n} drink the blood of the land. Something in the wild answers!`,
    stage: ['', 'A second fire kindles on the altar. Harder things come out of the wild!', 'A third fire kindles on the altar. The land itself seems to growl.', 'The last fire roars up. The altar\'s mightiest servants come!'],
    boss: b => `The altar splits with a roar: ${b} rises from it!`,
    won: n => `${n} goes dark and cold. It will sleep for a while.`,
    failed: n => `Nobody holds ${n}. Its creatures melt back into the wild.`,
    cold: n => `${n} is cold. Its fires will kindle again in time.`,
    idle: n => `${n}: old stones, stained dark. Step onto them to wake the rite.` };

  /* a rite's state; ph: idle | rite | boss | cool. kills: of this stage; made: creatures called this stage; serial: every creature
     ever called (their spots); quiet: the last second someone living was near; next: the next creature's second; at: the boss's
     second; up: the boss is out; until: the end of the cooling */
  AL.fresh = () => ({ ph: 'idle', stage: 0, kills: 0, made: 0, serial: 0, quiet: 0, next: 0, at: 0, up: false, until: 0 });
  AL.need = (site, st) => st.ph === 'rite' ? site.stages[st.stage][1] : st.ph === 'boss' ? 1 : 0;
  /* what an onlooker is shown (the client draws the altar from it; online it is sent as it is) */
  AL.view = (site, st, now) => ({ id: site.id, ph: st.ph, stage: st.stage, kills: st.kills, need: AL.need(site, st), left: st.ph === 'cool' ? Math.max(0, Math.round(st.until - now)) : 0 });
  AL.viewOk = v => !!v && typeof v === 'object' && !!AL.byId(v.id) && ['idle', 'rite', 'boss', 'cool'].includes(v.ph) && Number.isInteger(v.stage) && v.stage >= 0 && v.stage < 4;

  /* once a second: sense = { wake: someone living on the stones, near: someone living within holdR, alive: the rite's creatures
     alive (the boss not counted), boss: the boss alive }. Returns the acts the host carries out, in order:
       { do: 'wake' } · { do: 'stage', stage } · { do: 'spawn', type } · { do: 'boss', type } · { do: 'fail' } (banish everything) ·
       { do: 'cooled' }. A host that cannot place a creature calls AL.unspawn (it is tried again a second later). */
  AL.think = (site, st, now, sense) => {
    const acts = [], C = AL.CFG;
    if (st.ph === 'cool') { if (now >= st.until) { Object.assign(st, AL.fresh()); acts.push({ do: 'cooled' }); } return acts; }
    if (st.ph === 'idle') {
      if (!sense.wake) return acts;
      Object.assign(st, AL.fresh(), { ph: 'rite', quiet: now, next: now + 1 }); acts.push({ do: 'wake' });
    }
    if (sense.near) st.quiet = now;
    else if (now - st.quiet >= C.leave) { Object.assign(st, AL.fresh()); acts.push({ do: 'fail' }); return acts; }
    if (st.ph === 'rite') {
      const [type, need, cap] = site.stages[st.stage];
      if (st.kills >= need) {
        if (st.stage < site.stages.length - 1) { st.stage++; st.kills = 0; st.made = 0; st.next = now + 1; acts.push({ do: 'stage', stage: st.stage }); return acts; }
        st.ph = 'boss'; st.at = now + C.bossAfter; st.up = false; st.kills = 0; acts.push({ do: 'stage', stage: st.stage, last: true }); return acts;
      }
      /* one creature a beat while fewer than `cap` are out and the stage still wants more than are alive */
      if (now >= st.next && sense.alive < cap && st.kills + sense.alive < need) { st.next = now + C.every; st.made++; st.serial++; acts.push({ do: 'spawn', type }); }
      return acts;
    }
    if (st.ph === 'boss' && !st.up && now >= st.at) { st.up = true; acts.push({ do: 'boss', type: site.boss }); }
    return acts;
  };
  /* the host could not place what think asked for: it is asked again later */
  AL.unspawn = (st, boss) => { if (boss) st.up = false; else { st.made = Math.max(0, st.made - 1); st.next = 0; } };
  /* one of the rite's creatures died (any hand); boss: the boss did. Returns the acts: { do: 'won' } once the boss falls */
  AL.killed = (site, st, now, boss) => {
    if (boss) { if (st.ph !== 'boss') return []; Object.assign(st, AL.fresh(), { ph: 'cool', until: now + AL.CFG.cool }); return [{ do: 'won' }]; }
    if (st.ph === 'rite') st.kills++;
    return [];
  };
  /* where the n-th creature tries to come out: candidate points on the ring round the altar (the host takes the first it can stand on),
     the same offline and online */
  AL.spots = (site, n, k = 10) => {
    const out = [], a0 = unit(site.id + ':' + n) * Math.PI * 2, [r0, r1] = AL.CFG.ring;
    for (let i = 0; i < k; i++) { const a = a0 + i * 2.39996, r = r0 + (r1 - r0) * unit(site.id + ':' + n + ':' + i); out.push([Math.round((site.x + Math.cos(a) * r) * 100) / 100, Math.round((site.y + Math.sin(a) * r) * 100) / 100]); }
    return out;
  };
  /* the boss's spot: on the altar, or beside it */
  AL.bossSpots = site => [[site.x, site.y + 1.6], [site.x + 1.6, site.y], [site.x - 1.6, site.y], [site.x, site.y - 1.6], [site.x + 2.4, site.y + 2.4]];
  /* the message of an act, for whoever is in CFG.tellR (null: none) */
  AL.lineOf = (site, act, bossName) => act.do === 'wake' ? AL.LINES.wake(site.n) : act.do === 'stage' ? (act.last ? 'The fires gutter and die back. The altar is gathering itself…' : AL.LINES.stage[act.stage] || null)
    : act.do === 'boss' ? AL.LINES.boss(bossName || 'its champion') : act.do === 'won' ? AL.LINES.won(cap(site.n)) : act.do === 'fail' ? AL.LINES.failed(site.n) : null;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  AL.cap = cap;
  return AL;
});
