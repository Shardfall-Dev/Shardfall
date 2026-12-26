/* Deeds online (docs/design/DEEDS.md): what a character has done, how far along it is, and the title it wears for one. The deeds and
   every rule about them are the game's own (src/deeds.js SF.DEEDS); this file says who is credited, when the character's own state is
   looked at, and what the page is told. The state lives on the character (a.ch.deeds) and is saved with its progress
   (game.characters.deeds). Nothing here gives gold, items or power, and nothing sent says how many others have done a deed.
     · Counted from what the server itself resolved (World.questHappened) and from a creature's death (Population.hurt).
     · A dungeon's lord, an altar's champion or a named foe counts for everyone who fought it within STRUCK_S and still stands
       within NEAR tiles, and for their party beside them; every other creature for whoever brought it down (or whose pet did).
     · A practice creature and a Game Master event's creature count for nobody.
   Told to the character: combat { k: 'deeds', st, facts, got?, old? } — got: the deeds just finished; old: how many were already done
   when deeds began to be kept (once). */
import type { Creature, PlayerView } from './creatures';
import type { Actor } from './world';
import type { QEvent } from './quests';

export const DEEDS = { STRUCK_S: 120, NEAR: 40, EVERY: 10, SLOTS: 10 };   // each character's state is looked at every EVERY × SLOTS ticks (5 s)
export type DeedEvent = QEvent | { type: 'slain' | 'shared'; mon: string; undead?: boolean } | { type: 'treasure' };

export interface DeedHost {
  rules(): any;   // SF
  now(): number;   // seconds since the epoch
  byNid(nid: number): Actor | undefined;
  byId(characterId: string): Actor | undefined;
  petOwner(c: Creature): Actor | null;
  party(characterId: string): string[];   // the character ids of its party, itself too
  house(a: Actor): boolean;
  guild(a: Actor): boolean;
  tell(a: Actor, p: Record<string, unknown>): void;
  retitle(a: Actor): void;   // its title may have changed: those in view are told if it did
}

export class Deeds {
  stats = { done: 0 };
  constructor(private host: DeedHost) {}
  private get D() { return this.host.rules().DEEDS; }
  private facts(a: Actor) { return this.D.facts(a.ch.skills, a.ch.quests, { house: this.host.house(a), guild: this.host.guild(a) }); }
  private stateOf(a: Actor) { return a.ch.deeds || (a.ch.deeds = this.D.fresh()); }
  private tell(a: Actor, more: Record<string, unknown> = {}) { this.host.tell(a, { k: 'deeds', st: this.stateOf(a), facts: this.facts(a), ...more }); }
  private done(a: Actor, got: string[]) { this.stats.done += got.length; a.dirty = true; this.tell(a, { got }); }

  note(a: Actor, e: DeedEvent) {
    if (!a.ch || a.kind !== 'player') return;
    const r = this.D.note(this.stateOf(a), e, this.host.now());
    if (r.moved) a.dirty = true;
    if (r.got.length) this.done(a, r.got);
  }
  /* into the world: a character from before deeds were kept is given what its skills and work already show, without a fuss */
  enter(a: Actor) {
    if (!a.ch) return; const st = this.stateOf(a), first = !Object.keys(st.m).length && !Object.keys(st.d).length;
    const got: string[] = this.D.sync(st, this.facts(a), first ? 1 : this.host.now()); if (got.length) a.dirty = true;
    this.tell(a, got.length ? first ? { old: got.length } : { got } : {});
    this.host.retitle(a);
  }
  look(a: Actor) {
    if (!a.ch) return;
    const got: string[] = this.D.sync(this.stateOf(a), this.facts(a), this.host.now()); if (got.length) this.done(a, got);
    this.host.retitle(a);   // a skill that has reached its next rank shows without a new login
  }
  /* a wild creature died. from: whoever struck last (nid 0: a wound of someone who has left); t: its population's clock */
  fell(c: Creature, from: PlayerView | null, t: number) {
    if (c.practice || c.pet || c.summon || (c.d as any).gmEv) return;
    const f = from as unknown as Creature | Actor | null, near = (a: Actor) => a.realmId === c.realmId && Math.hypot(a.s.x - c.s.x, a.s.y - c.s.y) <= DEEDS.NEAR;
    const killer = !f || !f.nid ? null : (f as Creature).pet ? this.host.petOwner(f as Creature) : (f as Actor).kind === 'player' ? f as Actor : null;
    if (killer) this.note(killer, { type: 'slain', mon: c.type, undead: (c.d as any).f === 'undead' });
    if (!this.D.marked(c.type)) return;
    const with_ = new Set<Actor>();
    for (const [nid, at] of c.ghStruck || []) { const a = this.host.byNid(nid); if (a && a.kind === 'player' && t - at <= DEEDS.STRUCK_S && near(a)) with_.add(a); }
    if (killer) with_.add(killer);
    for (const a of [...with_]) for (const id of this.host.party(a.characterId)) { const b = this.host.byId(id); if (b && near(b)) with_.add(b); }
    for (const a of with_) if (a !== killer) this.note(a, { type: 'shared', mon: c.type });
  }
  /* the page's own two asks: its deeds, and which title to wear */
  ask(a: Actor, p: { op: string; title?: string }): string | null {
    if (!a.ch) return 'Deeds are not kept here.';
    if (p.op === 'view') { this.look(a); this.tell(a); return null; }
    const why = this.D.wear(this.stateOf(a), p.title, this.host.rules().CREATION.honourOf(a.ch)); if (why) return why;
    a.dirty = true; this.host.retitle(a); this.tell(a); return null;
  }
}
