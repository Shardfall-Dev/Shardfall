/* The people on the road can be hurt, and helped (docs/server/ROAD_RESCUE.md; the Living Wilderness plan's wounded survivor).
   ROAD_RESCUE=on, off by default.

   The pilgrims, pedlars and lost travellers of the road encounters (roadlife.ts) walk through land where beasts and brigands live, and
   until now nothing ever looked at them. With this on, a creature that would fight a townsperson goes for one it can see, when they are
   nearer than any character (the rule the escorted travellers have, World.escortStep), and its blows go through the one blow resolver
   (World.creatureHitsFolk). Nobody dies of it: at no health left they lie wounded, the attacker turns away and nothing goes for them
   again. Then either a player's bandage brings them up (the ordinary treatment: World.tendRoad / finishRoad), or they get up alone
   after RESCUE.lie seconds, as a townsman knocked down offline does. Helped, they thank the player by name and say what it was that
   hurt them and where it is now; that is read from the world, never made up. Then they walk on to their town, companions with them. One of a party is beaten down, not all of it.

   It pays nothing and drops nothing: no items, gold, fame or loot, and no dice of its own. Each party can be beaten down once, so a
   healer cannot keep one beside a wolf to practise on. Nothing is saved, as the passers-by themselves are not. */
import type { Folk } from './townsfolk';
import type { Fighter, Blow } from './merchant';

export const RESCUE = {
  hp: 45,          // a traveller's health: a few blows
  lie: 180,        // seconds until they get up unhelped (npcfight.js NPC_DOWN_TIME)
  rise: 1 / 3,     // the share of their health they have then
  caught: 4,       // seconds that they (and whoever walks with them) stop and cower after a blow, or with the attacker upon them
  upon: 4,         // an attacker this near is upon them
  cry: 6,          // seconds between two cries for help
  quiet: 12,       // after a word of this kind their ordinary talk waits, so it can be read
  moan: 20,        // and between two calls of somebody lying there
  nerveR: 14,      // creatures within this of them are asked
};
export interface Foe { x: number; y: number; dead: boolean }
export interface Hurt { f: Folk; fr: Fighter; down: boolean; beaten: boolean; upAt: number; sayAt: number; by: { nid: number; name: string } | null }
export interface RescueHost {
  now(): number;
  threaten(h: Hurt): boolean;                               // the creatures about them are asked to go for them (World.roadThreat); true: one is upon them
  tell(f: Folk, hp: number, say?: string): void;            // their state, to everyone who sees them
  foe(realmId: string, nid: number): Foe | null;            // where the one that hurt them is now (null: gone, or hiding)
  hears(realmId: string, x: number, y: number, r: number): boolean;
}
const CRIES = ['Help! Somebody help me!', 'Get it off me!', 'Over here! Please!'];
const MOANS = ['I cannot stand. Has anyone a bandage?', 'Is somebody there? I am bleeding.', 'Please. A clean cloth, anything.'];
const WAIT = ['Hold on, friend. Someone will come.', 'We are not leaving without you.', 'Breathe. Just breathe.'];
const WAY = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const first = (name: string) => name.split(',')[0];
/* the way from a to b in the words the page uses (online.js owGuideWay) */
export function wayTo(ax: number, ay: number, bx: number, by: number) { return WAY[(Math.round(Math.atan2(by - ay, bx - ax) / (Math.PI / 4)) + 8) % 8]; }
const an = (w: string) => (/^(the|an?) /i.test(w) ? w : (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w);

export class Rescue {
  private readonly by = new Map<number, Hurt>();
  readonly stats = { struck: 0, downed: 0, helped: 0, alone: 0 };
  constructor(readonly realmId: string, private host: RescueHost) {}

  /* a passer-by sets out: known from the first second they are looked at */
  private of(f: Folk): Hurt {
    let h = this.by.get(f.nid); if (h) return h;
    const fr: Fighter = { f, prof: 'trader', hp: RESCUE.hp, max: RESCUE.hp, dead: null, lastHit: -1e9, foe: 0, helpAt: -1e9, sw: { t: -1e9, ready: true } };   // the blow resolver reads a trader's outfit, as for an escorted traveller
    this.by.set(f.nid, h = { f, fr, down: false, beaten: false, upAt: 0, sayAt: -1e9, by: null }); return h;
  }
  forget(f: Folk) { this.by.delete(f.nid); }
  get size() { return this.by.size; }
  /* whom a creature may strike: someone still on their feet who was never beaten down */
  target(nid: number): Hurt | null { const h = this.by.get(nid); return h && !h.beaten ? h : null; }
  patient(nid: number): Hurt | null { return this.by.get(nid) || null; }
  down(f: Folk) { const h = this.by.get(f.nid); return !!h && h.down; }
  held(f: Folk) { const h = this.by.get(f.nid); return !!h && this.host.now() - h.fr.lastHit < RESCUE.caught; }
  quiet(f: Folk) { const h = this.by.get(f.nid); return !!h && this.host.now() - h.sayAt < RESCUE.quiet; }
  health(f: Folk) { const h = this.by.get(f.nid); return { hp: h ? Math.ceil(h.fr.hp) : RESCUE.hp, max: RESCUE.hp, road: 1 as const }; }

  /* once a second for an encounter's people */
  think(folk: Folk[]) {
    const now = this.host.now(); let lying: Hurt | null = null;
    for (const f of folk) {
      const h = this.of(f);
      if (h.down) {
        if (now >= h.upAt) { this.stats.alone++; this.rise(h, Math.round(h.fr.max * RESCUE.rise), 'I can stand. Just about.'); continue; }
        lying = h; this.speak(h, MOANS, RESCUE.moan);
      } else if (!h.beaten && this.host.threaten(h)) { h.fr.lastHit = now; this.speak(h, CRIES, RESCUE.cry); }
    }
    if (folk.some(f => this.of(f).beaten)) for (const f of folk) this.of(f).beaten = true;   // one of a party is enough: the others are let be
    if (lying) for (const f of folk) { const h = this.of(f); if (!h.down) this.speak(h, WAIT, RESCUE.moan); }
  }
  private speak(h: Hurt, lines: string[], every: number) {
    const now = this.host.now(), s = h.f.s; if (now - h.sayAt < every || !this.host.hears(this.realmId, s.x, s.y, 14)) return;
    h.sayAt = now; this.host.tell(h.f, h.fr.hp, lines[(Math.floor(now / every) + h.f.nid) % lines.length]);
  }
  /* a creature's blow (World.creatureHitsFolk): true when they are down and it turns away */
  hurt(h: Hurt, dmg: number, by: Blow | null): boolean {
    if (h.beaten) return true; const now = this.host.now();
    h.fr.lastHit = now; if (by) h.by = { nid: by.nid, name: by.name }; if (!(dmg > 0)) return false;
    this.stats.struck++; h.fr.hp = Math.max(0, h.fr.hp - dmg);
    if (h.fr.hp > 0) { this.speak(h, CRIES, RESCUE.cry); return false; }
    h.down = h.beaten = true; h.upAt = now + RESCUE.lie; h.sayAt = now; h.f.act = h.f.doing = 'wounded'; h.f.speed = 0; h.f.changed = true;
    this.stats.downed++; this.host.tell(h.f, 0, 'Ah! No more!'); return true;
  }
  private rise(h: Hurt, hp: number, say: string) {
    h.fr.hp = Math.min(h.fr.max, Math.max(1, hp)); if (h.down) { h.down = false; h.f.act = h.f.doing = 'walk'; h.f.changed = true; }
    h.sayAt = this.host.now(); this.host.tell(h.f, h.fr.hp, say);
  }
  /* a player's bandage took: the health it gave back */
  heal(h: Hurt, amount: number, helper: string): number {
    const was = h.fr.hp, hp = Math.min(h.fr.max, was + Math.max(1, Math.round(amount)));
    if (h.down) { this.stats.helped++; this.rise(h, hp, this.thanks(h, helper)); } else { h.fr.hp = hp; this.host.tell(h.f, hp, 'That is better. Thank you, ' + helper + '.'); }
    return Math.round(h.fr.hp - was);
  }
  /* what they say to whoever helped: who did it, and where it is this minute */
  thanks(h: Hurt, helper: string): string {
    const hi = 'Bless you, ' + helper + '.'; if (!h.by) return hi;
    const o = this.host.foe(this.realmId, h.by.nid), what = an(h.by.name), s = h.f.s;
    if (!o) return `${hi} It was ${what}. I did not see where it went.`;
    if (o.dead) return `${hi} It was ${what}, and it will not do it again.`;
    return `${hi} It was ${what}. It is still about, to the ${wayTo(s.x, s.y, o.x, o.y)}.`;
  }
  static nameOf(f: Folk) { return first(f.d.name); }
}
