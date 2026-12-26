/* UOR-1e, boats, ferries and the public moongates online (docs/server/VOYAGES.md), as the offline game does them:
     · A boat captain or ferry crew (anniabreen.js annTalk, abeerdoom.js abTalk) keeps a 'boat' post (economy.json, kind 'boat', with
       the route its role names). Beside one (the counters' reach), voyage { at } sails: the traveller is carried to the end of the
       route farther from the captain, free, as offline. Refused for a ghost ("I cannot carry the dead"), in the middle of a fight
       (game.js inCombat: struck or striking in the last 6 s) and by travelCheck (overweight, rooted, a blocked landing).
     · A public moongate (ANN.gates): standing within GATE_REACH of one (the reach the offline picker stays open at), voyage { to }
       steps out at the gate named (anniabreen.js annGateTo): at the exported landing point beside it (annArrival). No combat check,
       as offline; travelCheck and ghosts as Recall.
   Followers come along (QA-028, World.petsAlong): the pets within 24 m of the traveller arrive beside them at once, as offline; the pet's
   own catch-up (pets.ts follow.catchUp, 24 m) only runs within ACTIVE_RADIUS of a character, so it could not carry them this far. Pure helpers here; World (world.ts voyage) owns the move. */
export interface VoyageEnd { x: number; y: number; n: string }
export interface Route { id: string; kind: 'ferry' | 'boat'; a: VoyageEnd; b: VoyageEnd }
export interface Moongate { id: string; n: string; x: number; y: number; land: [number, number] }
export interface VoyageData { routes: Route[]; gates: Moongate[] }

export const VOYAGE = { GATE_REACH: 3.3, SLACK: .5, IN_COMBAT: 6 };   // SLACK: the server's place may trail the page's by a step, as the counters' reach + .5
export const VOYAGE_LINES = {
  dead: 'I cannot carry the dead. Find a healer first.',
  fight: 'You cannot leave in the middle of a fight.',
  noRoute: 'This captain has no boat today.',
  noGate: 'There is no moongate here.',
  same: 'You are already at that moongate.',
  unknownGate: 'That moongate does not exist.',
};

/* the end a captain standing at (x, y) sails to: the one farther from them (annTalk: fromA ? b : a) */
export function sailTo(rt: Route, x: number, y: number): VoyageEnd {
  const fromA = Math.hypot(rt.a.x - x, rt.a.y - y) < Math.hypot(rt.b.x - x, rt.b.y - y);
  return fromA ? rt.b : rt.a;
}
/* what the traveller is told on arrival (annTalk, annGateTo) */
export function sailLine(rt: Route, to: VoyageEnd) { return rt.kind === 'ferry' ? `The ferry carries you across to ${to.n}.` : `You sail to ${to.n}.`; }
export const gateLine = (g: Moongate) => `You step out of the moongate at ${g.n}.`;
/* the moongate a traveller at (x, y) stands at (annNearGate within the picker's reach), or null */
export function gateAt(gates: Moongate[], x: number, y: number): Moongate | null {
  let best: Moongate | null = null, bd: number = VOYAGE.GATE_REACH + VOYAGE.SLACK;
  for (const g of gates) { const d = Math.hypot(g.x - x, g.y - y); if (d < bd) { bd = d; best = g; } }
  return best;
}
