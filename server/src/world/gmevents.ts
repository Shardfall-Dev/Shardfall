/* SBX-8 — a realm's live Game Master events (gm/events.ts has the rules and limits; docs/server/GAME_MASTER.md "Live events").
   World owns one GmEvents and is its host: it spawns and banishes the creatures (Population.gmAt / banish), places and takes away
   the heralds (folk bodies, ids gmh:<event>:<n>, shown with the escorts' payload), tells those in view a herald's line, and sends
   the realm's decor to everyone in it. Nothing here is saved: a restart ends every event (its creatures, heralds and decor go with
   it; an event chest is ordinary ground and stays). Pure apart from the host. */
import { GM_EVENT, cleanLine, cleanName, groupSpots } from '../gm/events';
import { newFolk, type Folk } from './townsfolk';
import type { Creature } from './creatures';

export interface GmEventsHost {
  now(): number;   // world seconds
  nextNid(): number;
  stand(realmId: string, x: number, y: number): boolean;            // a creature may stand there (town ground too, never in a house)
  standFolk(realmId: string, x: number, y: number): boolean;        // a person or a prop may stand there
  spawn(realmId: string, type: string, x: number, y: number, o: { ev: string; name: string; loot: boolean; gm: string; hue?: string }): Creature | null;
  banish(realmId: string, c: Creature): void;
  alive(realmId: string, c: Creature): boolean;
  place(f: Folk): void; unplace(f: Folk): void;
  told(f: Folk, say: string): void;
  decorChanged(realmId: string): void;
}
export interface GmGroup { id: string; type: string; name: string; loot: boolean; x: number; y: number; at: number; members: Creature[]; spawned: number }
export interface GmHerald { id: string; f: Folk; line: string; every: number; next: number; said: number }
export interface GmDecor { id: string; kind: string; x: number; y: number }
export interface GmEvent {
  id: string; realm: string; name: string; gm: string; role: string; at: number; started: number;   // at: wall ms; started: world seconds
  groups: Map<string, GmGroup>; heralds: Map<string, GmHerald>; decor: Map<string, GmDecor>; chests: string[];
  seq: { g: number; h: number; d: number };
}
type R<T> = { ok: true; v: T } | { ok: false; why: string; code?: string };
const no = (why: string, code = 'refused'): { ok: false; why: string; code: string } => ({ ok: false, why, code });
const r2 = (v: number) => Math.round(v * 100) / 100;

export class GmEvents {
  readonly events = new Map<string, GmEvent>();
  stats = { started: 0, stopped: 0, spawned: 0, despawned: 0, lines: 0, decor: 0, chests: 0 };
  constructor(private host: GmEventsHost) {}

  liveIn(realmId: string) { let n = 0; for (const e of this.events.values()) if (e.realm === realmId) n++; return n; }
  get(id: string, realmId?: string): GmEvent | null { const e = this.events.get(id); return e && (!realmId || e.realm === realmId) ? e : null; }

  start(realmId: string, name: string, gm: { accountId: string; role: string }, id: string): R<GmEvent> {
    const nm = cleanName(name, GM_EVENT.nameMax); if (nm.length < GM_EVENT.nameMin) return no(`Name the event (${GM_EVENT.nameMin} letters or more).`, 'bad_request');
    if (this.liveIn(realmId) >= GM_EVENT.liveMax) return no(`At most ${GM_EVENT.liveMax} events run at once in a realm: stop one first.`, 'too_many');
    const e: GmEvent = { id, realm: realmId, name: nm, gm: gm.accountId, role: gm.role, at: Date.now(), started: this.host.now(), groups: new Map(), heralds: new Map(), decor: new Map(), chests: [], seq: { g: 0, h: 0, d: 0 } };
    this.events.set(id, e); this.stats.started++; return { ok: true, v: e };
  }
  /* everything of the event leaves the world; its chests stay on the ground (their items are in the journal already) */
  stop(id: string): R<{ creatures: number; heralds: number; decor: number; chests: number }> {
    const e = this.events.get(id); if (!e) return no('No such event is running.', 'not_found');
    let creatures = 0; for (const g of e.groups.values()) creatures += this.clearGroup(e, g);
    for (const h of e.heralds.values()) this.host.unplace(h.f);
    const out = { creatures, heralds: e.heralds.size, decor: e.decor.size, chests: e.chests.length };
    const hadDecor = e.decor.size > 0; this.events.delete(id); this.stats.stopped++;
    if (hadDecor) this.host.decorChanged(e.realm);
    return { ok: true, v: out };
  }
  stopAll(realmId?: string) { for (const e of [...this.events.values()]) if (!realmId || e.realm === realmId) this.stop(e.id); }
  private live(e: GmEvent, g: GmGroup) { g.members = g.members.filter(c => !c.pet && this.host.alive(e.realm, c)); return g.members; }   // owner 12-19: a rare-coated prize someone tamed is theirs, no longer the event's
  private clearGroup(e: GmEvent, g: GmGroup) { const m = this.live(e, g); for (const c of m) this.host.banish(e.realm, c); g.members = []; this.stats.despawned += m.length; return m.length; }
  aliveCount(e: GmEvent) { let n = 0; for (const g of e.groups.values()) n += this.live(e, g).length; return n; }

  spawn(e: GmEvent, o: { type: string; count: number; name: string; x: number; y: number; loot: boolean; gm: string; hue?: string }): R<GmGroup> {   // gm: the account raising it (named on its loot rows)
    if (e.groups.size >= GM_EVENT.groupsMax) return no(`An event spawns at most ${GM_EVENT.groupsMax} groups.`, 'too_many');
    const room = GM_EVENT.creaturesMax - this.aliveCount(e);
    if (o.count > room) return no(`An event has at most ${GM_EVENT.creaturesMax} creatures alive at once (${Math.max(0, room)} more now).`, 'too_many');
    const nm = cleanName(o.name, GM_EVENT.nameMax);
    const spots = groupSpots(o.x, o.y, o.count, (x, y) => this.host.stand(e.realm, x, y));
    if (!spots.length) return no('No creature can stand there.', 'no_room');
    const id = 'g' + (++e.seq.g), g: GmGroup = { id, type: o.type, name: nm, loot: o.loot, x: r2(o.x), y: r2(o.y), at: Date.now(), members: [], spawned: 0 };
    for (let i = 0; i < o.count; i++) {
      const p = spots[i % spots.length], c = this.host.spawn(e.realm, o.type, p[0], p[1], { ev: e.id, name: nm, loot: o.loot, gm: o.gm, ...(o.hue ? { hue: o.hue } : {}) });
      if (c) { g.members.push(c); g.spawned++; }
    }
    if (!g.members.length) { e.seq.g--; return no('No creature of that kind could be raised there.', 'no_room'); }
    e.groups.set(id, g); this.stats.spawned += g.members.length; return { ok: true, v: g };
  }
  despawn(e: GmEvent, group: string): R<number> {
    const g = e.groups.get(group); if (!g) return no('That event has no such group.', 'not_found');
    return { ok: true, v: this.clearGroup(e, g) };
  }
  /* a herald: a new one at the point (h absent), or an existing one given a new line; every 0 says it once */
  herald(e: GmEvent, o: { herald?: string; name?: string; line: string; every?: number; x: number; y: number }): R<GmHerald> {
    const line = cleanLine(o.line, GM_EVENT.lineMax); if (!line) return no('Write the herald\'s line.', 'bad_request');
    const every = o.every ? Math.max(GM_EVENT.everyMin, Math.min(GM_EVENT.everyMax, Math.floor(o.every))) : 0, now = this.host.now();
    let h = o.herald ? e.heralds.get(o.herald) : undefined, placed = false;
    if (o.herald && !h) return no('That event has no such herald.', 'not_found');
    if (!h) {
      placed = true;
      if (e.heralds.size >= GM_EVENT.heraldsMax) return no(`An event has at most ${GM_EVENT.heraldsMax} heralds.`, 'too_many');
      if (!this.host.standFolk(e.realm, o.x, o.y)) return no('Nobody can stand there.', 'no_room');
      const n = ++e.seq.h, id = 'h' + n, nm = cleanName(o.name, GM_EVENT.nameMax) || 'the herald';
      const f = newFolk(this.host.nextNid(), e.realm, { id: 'gmh:' + e.id + ':' + n, name: nm + ', herald of ' + e.name, role: 'crier', prof: 'crier', town: '', home: [r2(o.x), r2(o.y)], blocks: [] });
      f.act = f.doing = 'cry'; f.sent = 'cry|cry'; f.s.x = o.x; f.s.y = o.y; f.s.sect = 2;
      h = { id, f, line, every, next: Infinity, said: 0 }; e.heralds.set(id, h); this.host.place(f);
    }
    /* a herald already standing says it at the next step; a new one a second later (#499 CI: World.step runs this step before the
       interest pass of the same tick, so the step right after placing could cry the line before anyone had the herald in view) */
    h.line = line; h.every = every; h.next = placed ? now + 1 : now;
    return { ok: true, v: h };
  }
  heraldGone(e: GmEvent, herald: string): R<true> {
    const h = e.heralds.get(herald); if (!h) return no('That event has no such herald.', 'not_found');
    this.host.unplace(h.f); e.heralds.delete(herald); return { ok: true, v: true };
  }
  private say(h: GmHerald) { h.said++; this.stats.lines++; this.host.told(h.f, h.line); }
  decorAdd(e: GmEvent, kind: string, x: number, y: number): R<GmDecor> {
    if (e.decor.size >= GM_EVENT.decorMax) return no(`An event sets out at most ${GM_EVENT.decorMax} props.`, 'too_many');
    if (!this.host.standFolk(e.realm, x, y)) return no('There is no room for it there.', 'no_room');
    const d: GmDecor = { id: 'd' + (++e.seq.d), kind, x: r2(x), y: r2(y) }; e.decor.set(d.id, d); this.stats.decor++;
    this.host.decorChanged(e.realm); return { ok: true, v: d };
  }
  decorGone(e: GmEvent, id: string): R<true> {
    if (!e.decor.delete(id)) return no('That event has no such prop.', 'not_found');
    this.host.decorChanged(e.realm); return { ok: true, v: true };
  }
  /* what every client in the realm draws: [event, id, kind, x, y] */
  decorOf(realmId: string): [string, string, string, number, number][] {
    const out: [string, string, string, number, number][] = [];
    for (const e of this.events.values()) if (e.realm === realmId) for (const d of e.decor.values()) out.push([e.id, d.id, d.kind, d.x, d.y]);
    return out;
  }
  /* once a second: a herald's new line is said, and a repeating line again */
  step() {
    const now = this.host.now();
    for (const e of this.events.values()) for (const h of e.heralds.values()) if (now >= h.next) { h.next = h.every ? now + h.every : Infinity; this.say(h); }
  }
  view(e: GmEvent) {
    return { id: e.id, realm: e.realm, name: e.name, gm: e.gm, role: e.role, at: new Date(e.at).toISOString(),
      groups: [...e.groups.values()].map(g => ({ id: g.id, type: g.type, name: g.name || null, loot: g.loot, x: g.x, y: g.y, spawned: g.spawned, alive: this.live(e, g).length })),
      heralds: [...e.heralds.values()].map(h => ({ id: h.id, name: h.f.d.name, x: r2(h.f.s.x), y: r2(h.f.s.y), line: h.line, every: h.every, said: h.said })),
      decor: [...e.decor.values()], chests: e.chests.slice() };
  }
  list(realmId?: string) { return [...this.events.values()].filter(e => !realmId || e.realm === realmId).map(e => this.view(e)); }
}
