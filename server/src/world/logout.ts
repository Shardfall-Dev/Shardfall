/* D-05 — leaving the world, as in the old days (owner decision 2026-12-06, docs/server/LOGOUT.md).
   A character whose player leaves (the Leave button, closing the page, signing out, or a lost connection: a disconnect is treated
   exactly like a logout) stays in the world, where it can be attacked, for LOGOUT.lingerSeconds (five minutes), unless it rests
   safely at that moment:
     · inside an inn (resources.json `inns`, the inside of every inn's walls, an inn's floor upstairs included) and out of combat
       for LOGOUT.combatSeconds (two minutes: no blow given or taken, no harmful spell); or
     · inside a player house where it is the owner, a co-owner or a friend, out of combat as long (MP-08h-03); or
     · by its own secure campfire (camping.ts) with a bedroll in its pack. A secure camp counts even after a fight, as it always did.
   A character that rests safely leaves at once (a lost connection still keeps the short reconnect grace, so a phone that drops
   for a moment comes back seamlessly). A Greenhand (shared/greenhand.js,
   a new player's first 5 hours) leaves at once from anywhere, as the classic new player did.
   Pure apart from what it is given: no I/O, no timers. */

export const LOGOUT = { lingerSeconds: 300, combatSeconds: 120 };

export type Inn = [number, number, number, number, string];   // [x0, y0, x1, y1, name]: the inside of an inn's walls
export type Rest = 'inn' | 'camp' | 'greenhand' | 'house' | null;

export const inInn = (inns: Inn[], x: number, y: number) => inns.some(r => x >= r[0] && x < r[2] && y >= r[1] && y < r[3]);

/* Where the character rests safely, or null. now and lastCombat are seconds on the world's clock; camp is true when it stands by
   its own secure fire with a bedroll (the World works that out from its fires). */
export function safeRest(o: { inns: Inn[]; x: number; y: number; now: number; lastCombat: number; camp: boolean; greenhand?: boolean; house?: boolean }): Rest {
  if (o.greenhand) return 'greenhand';   // a Greenhand leaves at once from anywhere (docs/design/GREENHAND.md, uo.com: "You can log out instantly from anywhere.")
  if (o.camp) return 'camp';
  if (inInn(o.inns, o.x, o.y) && o.now - o.lastCombat >= LOGOUT.combatSeconds) return 'inn';
  if (o.house && o.now - o.lastCombat >= LOGOUT.combatSeconds) return 'house';   // MP-08h-03: inside a house where it is owner, co-owner or friend, as an inn
  return null;
}

/* What the player is told when another character of the account cannot come in yet, or when one leaves */
export const lingerLine = (name: string, seconds: number) =>
  `${name} is still in the world for ${Math.max(1, Math.ceil(seconds))} more seconds. Log out inside an inn or your house, or by your own secure camp with a bedroll, to leave at once.`;
