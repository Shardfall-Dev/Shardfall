/* Pet orders (SF_PETORDERS, controls programme stage C14, owner Asmax 2026-12-18; docs/controls/PETS_WINDOW.md).
   What each order a tamer gives means, in one place for the game (src/game.js petTick, src/magic.js summonTick, src/petwin.js) and
   the server (server/src/world/creatures.ts petAct / summonAct, world.ts petCommand), so an order does the same thing offline and
   online. Pure: no DOM, no network, no clock or dice of its own.
     · follow: a step behind the owner, each pet on its own spot (followSpot);
     · stay:   stand where it was told (and wait there through a save);
     · attack: go for the one creature or character named ("All Kill"), then back to follow when it is gone;
     · guard:  follow the owner, and go for whoever attacks the owner (a creature hunting the owner, or a character who harmed the
               owner in the last GUARD.memory seconds) within GUARD.radius of the owner; when that one is dead, gone or drawn more
               than GUARD.leash from the owner, back to guarding (never to plain follow);
     · halt:   ("Stop", peace) drop the target at once, stand still and stay passive until the next order.
   Every order still goes through the control-chance roll (80 % Animal Taming + 20 % Animal Lore against the creature, SK.controlChance),
   once per pet, exactly as follow / stay / attack always did. Guard and halt are kept through a save (as stay is); attack is not. */
(function (root, factory) {
  const R = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else root.SF_PETORDERS = R;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const ORDERS = ['follow', 'stay', 'attack', 'guard', 'halt'];
  const SAVED = ['follow', 'stay', 'guard', 'halt'];
  const PO = {
    ORDERS, SAVED,
    GUARD: { radius: 10, leash: 16, look: 1, memory: 8 },   // metres from the owner; a fresh look every second; harm this many seconds old still counts
    /* what the owner says, and how the window names the order now */
    SAY: { follow: 'Heel.', stay: 'Stay.', attack: 'Attack!', guard: 'Guard me.', halt: 'Stop!' },
    LABEL: { follow: 'following', stay: 'staying', attack: 'attacking', guard: 'guarding you', halt: 'stopped' },
    ok: o => ORDERS.indexOf(o) >= 0,
    /* an order that fights (attack: the one named; guard: whoever attacks the owner) */
    fights: o => o === 'attack' || o === 'guard',
    /* an order that stands where it is (no following through stairs, gates or boarding) */
    holds: o => o === 'stay' || o === 'halt',
    /* the order a save keeps (an unknown or attack order is follow) */
    saved: o => SAVED.indexOf(o) >= 0 ? o : 'follow',
    /* guard: of the owner's attackers ({ id, x, y }), the nearest to the owner within GUARD.radius (ties: the lower id), or null */
    guardPick(owner, list) {
      let best = null, bd = Infinity; const r = PO.GUARD.radius;
      for (const c of list || []) {
        if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
        const d = Math.hypot(c.x - owner.x, c.y - owner.y); if (d > r) continue;
        if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && String(c.id) < String(best.id))) { bd = d; best = c; }
      }
      return best;
    },
    /* guard: is the one being fought still close enough to the owner to chase */
    guardKeeps: (owner, t) => !!t && Math.hypot(t.x - owner.x, t.y - owner.y) <= PO.GUARD.leash,
    /* follow (owner, 2026-12-19: "two horses follow me, one is on top of the other"): every pet following one owner has its own spot
       behind them, at least SPOT.gap m from every other, so two horses never stand in each other. k: the pet's place among the
       owner's followers this step (0 the first); past the eight spots a further ring further back. near: close enough to its spot. */
    SPOT: { near: .45, gap: .9, at: [[-.8, .8], [-1.7, .3], [-.3, 1.7], [-1.8, 1.4], [-1, 2.3], [-2.6, .9], [-2.5, 2.1], [.1, 2.6]] },
    followSpot(x, y, k) {
      const A = PO.SPOT.at, n = A.length, i = (k | 0) % n, r = Math.floor((k | 0) / n), o = A[i < 0 ? 0 : i];
      return { x: x + o[0] - 2.4 * r, y: y + o[1] + 2.4 * r };
    },
    /* guard: did this character's harm (world time) come recently enough to count as an attack on the owner */
    guardFresh: (at, now) => Number.isFinite(at) && now - at <= PO.GUARD.memory,
  };
  return PO;
});
