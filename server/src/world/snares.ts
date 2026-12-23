/* Snare kits online (docs/server/DUNGEON_DEVICES.md "Snares"): the offline game's snares (src/game.js ABIL.trap, TASKS.trap,
   worldTick, untrapUse, TASKS.disarm) as the server's. This file holds the realm's snares and their rules; world.ts does the work on
   people, creatures and items (setSnare, unsnare, snareStep, springSnare).

   A snare is seen by the one who set it and their party, and by whoever finds it with Detecting Hidden or Unveil; everyone else
   walks into it. It never springs on its setter, on their party, on a tame animal or on a summons. On another player it is the
   setter's attack under the law, as a rune trap is. It lasts SF.TRAP.life and goes with its setter when they leave the world, so
   nobody is hurt by a hand that is no longer there to answer for it; a restart finds none. */
export interface Snare { id: number; realm: string; x: number; y: number; by: string; armedAt: number; until: number; diff: number; seen: Set<string> }
export interface SnareView { id: number; x: number; y: number; mine?: boolean }
interface TrapRules { arm: number; life: number; max: number; spacing: number }

export const SNARE = {
  item: 'trapkit', salvage: 'ironshard', diff: 40,
  walkerR: .6, creatureR: .7,        // game.js worldTick: how near a person or a creature springs it
  reach: 2, slack: .5,               // disarming
  every: 20, again: 100,             // ticks: who sees what is looked at once a second, and told again every five (a page that reconnected)
  view: 60,                          // m: a snare further off is not sent
};
export const SNARE_LINES = {
  none: 'You need a snare kit (Tinkering makes them).',
  max: 'You already have two snares set.',
  near: (m: number) => `Snares must be at least ${m} m apart.`,
  aboard: 'You cannot set a snare on a deck.',
  lost: 'You no longer have a snare kit. No snare is set.',
  gone: 'That trap is no longer there to disarm.',
  mine: 'That snare is your own side\'s.',
  far: 'Stand beside the snare.',
  unknown: 'There is no known trap here.',
};

export class Snares {
  list: Snare[] = [];
  private ids = 0;
  private told = new Map<string, string>();   // character -> the ids its page was last sent
  /* why no snare may be set here by this character, or null */
  refusal(T: TrapRules, realm: string, by: string, x: number, y: number): string | null {
    let mine = 0, close = false;
    for (const s of this.list) if (s.realm === realm) { if (s.by === by) mine++; if (Math.hypot(s.x - x, s.y - y) < T.spacing) close = true; }
    return mine >= T.max ? SNARE_LINES.max : close ? SNARE_LINES.near(T.spacing) : null;
  }
  add(T: TrapRules, realm: string, by: string, x: number, y: number, now: number): Snare {
    const s: Snare = { id: ++this.ids, realm, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, by, armedAt: now + T.arm, until: now + T.life, diff: SNARE.diff, seen: new Set([by]) };
    this.list.push(s); return s;
  }
  get(id: number, realm: string): Snare | undefined { return this.list.find(s => s.id === id && s.realm === realm); }
  /* false: it was already gone (sprung or taken up this very tick), so nothing may happen twice */
  drop(s: Snare): boolean { const i = this.list.indexOf(s); if (i < 0) return false; this.list.splice(i, 1); return true; }
  /* the ones past their time, or whose setter is no longer in that realm, are gone */
  expire(now: number, present: (id: string, realm: string) => boolean) {
    this.list = this.list.filter(s => now <= s.until && present(s.by, s.realm));
  }
  /* what a character's page draws; null when it already has exactly that (unless again) */
  viewFor(id: string, realm: string, x: number, y: number, friends: (by: string) => boolean, again: boolean): SnareView[] | null {
    const out: SnareView[] = [];
    for (const s of this.list) {
      if (s.realm !== realm || Math.hypot(s.x - x, s.y - y) > SNARE.view) continue;
      const own = s.by === id || friends(s.by);
      if (own || s.seen.has(id)) out.push(own ? { id: s.id, x: s.x, y: s.y, mine: true } : { id: s.id, x: s.x, y: s.y });
    }
    const sig = out.map(s => s.id + (s.mine ? 'm' : '')).join(), was = this.told.get(id) || '';
    if (sig === was && !(again && sig)) return null;
    if (sig) this.told.set(id, sig); else this.told.delete(id);
    return out;
  }
}
