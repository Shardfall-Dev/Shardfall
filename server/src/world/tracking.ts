/* UOR-1e, Tracking online (docs/server/TRACKING.md): game.js track / trackKind / trackList / trackStart / trackFollow / trackUpdate.
   track { op: 'look', kind } | { op: 'follow', nid } | { op: 'stop' }:
     · look: once in TRACK.cd seconds (game.js skillDelay('track', 10)); Tracking stays hidden (game.js KEEPS_HIDDEN). Tracking is
       checked in 0–100 (and learned); a failure, or nobody of that kind in range, is "You see no evidence of those in the area.".
       A success lists the TRACK.list nearest of that kind within SK.trackRange(skill) (the classic 10 + skill / 10 tiles at 2.5 m a
       tile) with their name, where they stand and how far: the character hears combat { k: 'track', ph: 'list', kind, list }.
       Kinds as offline: animals (the game's animal species), people (other characters, townsfolk, guards, shopkeepers and the
       humanoid creatures: smugglers, bandits, captains, orcs, lizardmen) and monsters (every other creature). Pets and summons
       (offline 'pet', no kind), the dead, ghosts and the hidden are never listed.
     · follow: one of the last list (for TRACK.listFor seconds) is followed for TRACK.follow seconds while it stays within 1.5 × the
       range: once a second the character hears combat { k: 'track', ph: 'trail', nid, name, x, y, d }, and the arrow points there;
       out of range, out of time, dead, hidden or gone: { ph: 'cold', msg: 'The trail goes cold.' }. A new look or follow replaces it.
     · stop: forget the trail ({ ph: 'stop' }).
   Pure helpers here; World (world.ts track*) owns the bodies and the clock. */
import { HUMANOID } from './theft';

export const TRACK = { cd: 10, list: 8, follow: 90, rangeMul: 1.5, listFor: 60, pulseTicks: 20 };
export type TrackKind = 'animals' | 'monsters' | 'people';
export const TRACK_KINDS: TrackKind[] = ['animals', 'monsters', 'people'];
export const TRACK_OPS = ['look', 'follow', 'stop'];
export const TRACK_LINES = { none: 'You see no evidence of those in the area.', cold: 'The trail goes cold.', lost: 'That trail is no longer there to follow.',
  wait: (s: number) => `You must wait to track again (${s} s).`, found: (n: string) => `You find the trail of ${n}.` };
export interface Sighting { nid: number; name: string; x: number; y: number; d: number }
export interface TrackState { kind: TrackKind | null; list: number[]; listUntil: number; trail: { nid: number; until: number; range: number; name: string; body: { realmId: string; cell: number; s: { x: number; y: number } } } | null }

/* game.js trackKind for a creature: no kind for a pet or summon, the dead or the hidden */
export function creatureKind(c: { dead?: boolean; pet?: unknown; hidden?: unknown; type: string; d: { cls?: string } }): TrackKind | null {
  if (c.dead || c.pet || c.hidden) return null;
  return c.d.cls === 'animal' ? 'animals' : HUMANOID[c.type] ? 'people' : 'monsters';
}
/* the nearest `max` sightings, nearest first (game.js trackList) */
export function nearest(all: Sighting[], max = TRACK.list): Sighting[] { return all.sort((a, b) => a.d - b.d || a.nid - b.nid).slice(0, max); }
export const freshTrack = (): TrackState => ({ kind: null, list: [], listUntil: 0, trail: null });
