/* What the people on the road have seen (docs/server/ROAD_WITNESS.md; the Living Wilderness plan's witness account, WILDERNESS_CLUES).
   ROAD_WITNESS=on, off by default.

   The pilgrims, pedlars and lost travellers of the road encounters (roadlife.ts) say a line now and then to whoever is in earshot. With
   this on, the first of a party tells, in place of some of those lines, of something that is really there at that moment: dangerous
   creatures, a camp, a wreck, somebody lying hurt, or game to hunt. Which way and roughly how far, in words; never a spot on the map.
     · it is looked up when the line is said and at no other time, among what stands within WITNESS.near of the speaker;
     · nothing that hides is told of, no character ever is, nor anybody's pet, a quest's creature or a Game Master's event;
     · the same thing is told once in WITNESS.again seconds, and an ordinary line comes between two accounts.
   It rolls no dice, moves nothing, gives nothing and is not saved. */
import RL = require('../../../shared/roadlife');
import { wayTo } from './rescue';

export const WITNESS = {
  near: 60,      // metres round the speaker that they may have seen
  close: 16,     // nearer than this it needs no telling
  far: 34,       // from here on it is a good way off
  group: 14,     // the same creatures this near each other are one band
  again: 90,     // seconds before a party tells of the same thing again
  diff: 35,      // creatures easier than this (rats, slimes) worry nobody
};
export type SightKind = 'hurt' | 'camp' | 'foe' | 'wreck' | 'fire' | 'ashes' | 'game';
export interface Sight { k: SightKind; x: number; y: number; id: string; name?: string; f?: string; w?: number }   // id: what it is (a creature's type, a camp's id); name, f, w: a creature's name, faction and difficulty
const RANK: Record<SightKind, number> = { hurt: 600, camp: 500, foe: 200, wreck: 150, fire: 60, ashes: 50, game: 10 };   // a foe's difficulty (35-99) is added to its rank

const LINES: Record<SightKind, string[]> = {
  hurt: ['Somebody is lying hurt, {far} to the {way}. Have you a bandage?', 'There is a traveller down, {far} to the {way}. {We} could not carry them.'],
  camp: ['A camp, {far} to the {way}, and not a friendly one. {We} went round.', 'Keep your voice down. There is a camp {far} to the {way}.'],
  foe: ['Not that way! {What}, {far} to the {way}.', '{We} saw {what}, {far} to the {way}. Go carefully.', '{What}, {far} to the {way}. {We} did not stay to look twice.'],
  wreck: ['There is a cart broken on the road, {far} to the {way}. Nobody with it.', '{We} passed a wrecked cart, {far} to the {way}. It was not the weather that did it.'],
  fire: ['There is a fire {far} to the {way}, and decent folk round it.', 'If you are tired, there are travellers camped {far} to the {way}.'],
  ashes: ['Somebody camped {far} to the {way}. The ashes are cold now.', 'An empty camp, {far} to the {way}. {We} did not linger.'],
  game: ['{What}, {far} to the {way}, if you are hungry.', '{We} saw {what}, {far} to the {way}. A fine sight.'],
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), an = (w: string) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
/* n of a kind, in the words of somebody who did not go closer: the great ones of the dungeons have names nobody says on the road */
export function crowd(name: string, f: string, n: number, game = false): string {
  if (/^the |[A-Z]/.test(name)) return 'something I will not name';
  if (f === 'criminals') return n > 1 ? 'brigands' : 'a brigand';
  if (n < 2) return an(name); if (n === 2) return 'two ' + RL.plural(name);
  return (game ? 'a herd of ' : f === 'predators' ? 'a pack of ' : f === 'arachnids' ? 'a nest of ' : 'a band of ') + RL.plural(name);
}
export class Witness {
  private told = new WeakMap<object, { at: Map<string, number>; last: boolean }>();   // each party: what it told of and when, and whether its last word was an account
  stats = { asked: 0, told: 0 };
  constructor(private look: (x: number, y: number, r: number, party: object) => Sight[]) {}
  /* the next word of a party's first member at (x, y), or null for one of their ordinary lines */
  word(party: object, x: number, y: number, now: number, many: boolean, seed: string): string | null {
    let t = this.told.get(party); if (!t) this.told.set(party, t = { at: new Map(), last: false });
    if (t.last) { t.last = false; return null; }
    this.stats.asked++; const D = (s: Sight) => Math.hypot(s.x - x, s.y - y), all = this.look(x, y, WITNESS.near, party);
    let best: Sight | null = null, br = 0, bd = 0;
    for (const s of all) {
      const d = D(s); if (d > WITNESS.near || d < WITNESS.close || now - (t.at.get(s.k + ':' + s.id) ?? -1e9) < WITNESS.again) continue;
      const r = RANK[s.k] + (s.w || 0); if (!best || r > br || (r === br && d < bd)) { best = s; br = r; bd = d; }
    }
    if (!best) return null; const b = best;
    t.at.set(b.k + ':' + b.id, now); t.last = true; this.stats.told++;
    const n = b.name ? all.filter(s => s.k === b.k && s.id === b.id && Math.hypot(s.x - b.x, s.y - b.y) <= WITNESS.group).length : 1;
    const what = b.name ? crowd(b.name, b.f || '', n, b.k === 'game') : '', We = many ? 'We' : 'I';
    const o: Record<string, string> = { what, What: cap(what), We, way: wayTo(x, y, b.x, b.y), far: bd < WITNESS.far ? 'not far' : 'a good way' };
    return RL.pickOf(LINES[b.k], seed + ':w' + Math.floor(now)).replace(/\{(\w+)\}/g, (_: string, k: string) => o[k] ?? '');
  }
}
