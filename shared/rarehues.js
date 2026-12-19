/* Rare-coloured animals (SF_RAREHUES, owner Asmax 2026-12-19: "some rare colours of animal, very small chance to spawn after kill …
   could be good for trade"; "No its not pokemon, rare spawn"; design docs/design/RARE_HUES.md).
   When a spawner brings a tameable animal back into the world after one was killed or tamed (a respawn, never the boot fill or a
   save being read back), there is a CHANCE in a thousand that it comes in a rare coat: one of its species' few rare hues. It is
   named for its coat ("a pale ghostly horse"), drawn in it, and keeps it for ever: tamed, stabled, ridden, bonded, revived, traded
   or sold. The coat is cosmetic only: no stat, skill, loot, taming minimum or price changes. A Game Master may raise one for an
   event (the offline GM panel; online the event spawn's `hue`, which is the one kind of event creature a player may tame).
   One table for the game (src/ecology.js, src/game.js, src/stables.js, src/mounts.js, src/online.js) and the server
   (server/src/world/creatures.ts, pets.ts, world.ts, gmevents.ts). Pure: no DOM, no network, no clock or dice of its own. */
(function (root, factory) {
  const R = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else root.SF_RAREHUES = R;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  /* the coats: what a coat is called (before the species' name) and the colour its body is painted in (the bestiary sheet's colour
     mask, luminance kept, as the ordinary coat variants are; procedural art is drawn in it) */
  const HUES = {
    ghostly: { n: 'pale ghostly', c: '#b8e6ee' },
    sickly:  { n: 'sickly green', c: '#8aa83a' },
    ember:   { n: 'ember red',    c: '#a3301c' },
    frost:   { n: 'frost blue',   c: '#7fb2e6' },
    shadow:  { n: 'shadow black', c: '#232b50' },
    gilded:  { n: 'gilded',       c: '#d0a23a' },
    dusk:    { n: 'dusk violet',  c: '#6b4aa0' }
  };
  /* each tameable species' rare coats (2-4, none that its ordinary coats already wear); any other tameable kind takes DEFAULT */
  const DEFAULT = ['ghostly', 'sickly', 'ember'];
  const BY = {
    horse: ['ghostly', 'sickly', 'shadow', 'gilded'],
    dire_wolf: ['frost', 'shadow', 'ember', 'ghostly'], grey_wolf: ['frost', 'shadow', 'ember'], timber_wolf: ['frost', 'shadow', 'ghostly'], hound: ['frost', 'shadow', 'ghostly'],
    bear: ['ember', 'dusk', 'gilded'], black_bear: ['ember', 'frost', 'gilded'], grizzly_bear: ['ember', 'dusk', 'frost'],
    deer: ['ghostly', 'gilded', 'frost'], hare: ['gilded', 'frost', 'dusk'], rat: ['sickly', 'ember', 'ghostly'], boar: ['ember', 'shadow', 'sickly'],
    spider: ['ember', 'frost', 'gilded'], giant_spider: ['ember', 'frost', 'gilded'], snapper: ['gilded', 'frost', 'ember'], wreckcrab: ['frost', 'gilded', 'ghostly'],
    cougar: ['shadow', 'frost', 'gilded'], cow: ['ember', 'frost', 'dusk'], sheep: ['sickly', 'frost', 'dusk'], goat: ['ember', 'frost', 'gilded'],
    alligator: ['ghostly', 'gilded', 'ember'], great_hart: ['ghostly', 'gilded', 'frost'], dread_spider: ['ember', 'frost', 'ghostly']
  };
  /* one respawn in a thousand. A realm holds about 1,900 tameable animals; a hunter who kills 60-100 an hour meets a rare coat about
     once a day of play, and a realm of a few hundred players sees a handful an hour, spread over the whole map, most of them out of
     the taming reach of whoever finds them: rare enough to be worth trading, common enough that every tamer will meet one. */
  const CHANCE = 0.001;   // the coats are tuned away from the ordinary ones: ghostly is a cold spectral white-blue (not the white horse), shadow a blue-black (not the black horse)
  const RH = {
    HUES, BY, DEFAULT, CHANCE,
    /* a kind that may come in a rare coat: one with a taming minimum (SF.SK.TAME_MIN), never a pack animal or a boss */
    eligible(SF, type, d) {
      if (!SF || !SF.SK || typeof type !== 'string') return false;
      if (typeof SF.SK.TAME_MIN[type] !== 'number') return false;
      if (SF.SK.PACK_BEASTS && SF.SK.PACK_BEASTS[type]) return false;
      return !(d && (d.boss || d.scout));
    },
    /* the rare coats a kind can wear */
    list: type => (Object.prototype.hasOwnProperty.call(BY, type) ? BY[type] : DEFAULT).slice(),
    /* is this a coat this kind can wear? (a save or a client that names anything else is read as no coat) */
    ok: (type, hue) => typeof hue === 'string' && Object.prototype.hasOwnProperty.call(HUES, hue) && RH.list(type).indexOf(hue) >= 0,
    /* a hue read back from a save: the coat, or undefined */
    clean: (type, hue) => (RH.ok(type, hue) ? hue : undefined),
    /* a respawn's roll: rng() < chance, then a second draw picks the coat. null: an ordinary coat. */
    roll(SF, type, d, rng, chance) {
      if (!RH.eligible(SF, type, d)) return null;
      const ch = typeof chance === 'number' ? chance : RH.CHANCE;
      if (!(rng() < ch)) return null;
      const l = RH.list(type); return l[Math.min(l.length - 1, Math.floor(rng() * l.length))];
    },
    /* the creature's name in its coat: "pale ghostly horse" (n: the species' own name) */
    name: (hue, n) => (hue && HUES[hue] ? HUES[hue].n + ' ' + n : n),
    /* the colour a coat paints, '#rrggbb' */
    colour: hue => (hue && HUES[hue] ? HUES[hue].c : null),
    /* what Animal Lore says of it */
    lore: hue => (hue && HUES[hue] ? 'Its coat is a rare ' + HUES[hue].n + '.' : null)
  };
  return RH;
});
