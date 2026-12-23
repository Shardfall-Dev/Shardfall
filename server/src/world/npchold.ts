/* Living Wilderness — what the realm's NPCs hold of people's things, in memory (docs/server/NPC_CUSTODY.md; the database half is
   custody.ts). The world asks for moves in the tick; the gateway writes all a realm waits for in one transaction
   (Gateway.npcWrite) and answers with receipts. Until then:
     · a take: the item is off the body and World.taken has it, so every ground snapshot still shows it where it lay;
     · a death: the items lie on the NPC's body in World.settling, so nobody takes them and no ground snapshot shows them.
   Each move is in transit under a key of its own ('npc:<op>'). A move that is not written stays first in line and is tried again
   with the same operation id, so nothing here is ever guessed: an item is where the last receipt says it is. */
import crypto = require('node:crypto');
import type { Remains } from './items';
import type { GroundItem } from './ground';
import { CUSTODY, npcRights, type CustodySave, type Move, type Receipt, type RightsAt } from './custody';

interface Taker { npc: string; name: string; outlaw: boolean; x: number; y: number; reach: number }
/* told: one crime for all that one search took, whether goods without an id or the first committed take made it */
interface Search { told: boolean; robbed: () => void }
export type Pending = { move: Move; realmId: string; r: Remains } & ({ k: 'take'; it: any; search: Search } | { k: 'drop'; items: any[] });
export interface HoldHost {
  SF(): any;
  rights(r: Remains): Omit<RightsAt, 'npc' | 'reach'>;   // the body as the law sees it now
  person(owner: string | null): boolean;                 // a character, not one of the world's people
  taking(key: string, r: Remains, it: any): void;        // World.taken
  settling(key: string, items: any[]): void;             // World.settling
  settled(key: string): void;                            // both are the database's now
  changed(r: Remains): void;
  lying(r: Remains): boolean;                            // still in the world
  lost(r: Remains, it: any): void;                       // an item that came back to a body which is gone
  log(msg: string, extra: Record<string, unknown>): void;
}

export class NpcHold {
  on = false;                                            // NPCs may take (NPC_CUSTODY). What is held already is dropped either way
  due: (realmId: string) => void = () => {};             // the gateway: something waits to be written
  readonly stats = { taken: 0, dropped: 0, refused: 0 };
  private realms = new Map<string, Map<string, any[]>>();
  private line = new Map<string, Pending[]>();
  constructor(private host: HoldHost) {}

  private of(realmId: string) { let m = this.realms.get(realmId); if (!m) this.realms.set(realmId, m = new Map()); return m; }
  list(realmId: string, npc: string): readonly any[] { return this.of(realmId).get(npc) || []; }
  any(realmId: string) { return this.of(realmId).size > 0 || this.waiting(realmId).length > 0; }
  kg(realmId: string, npc: string) { let k = 0; for (const it of this.list(realmId, npc)) k += this.host.SF().itemKg(it); return k; }
  waiting(realmId: string): readonly Pending[] { return this.line.get(realmId) || []; }
  waitingRealms() { return [...this.line.keys()].filter(r => this.waiting(r).length); }
  /* a body somebody's things are still on their way to does not decay under them */
  owes(r: Remains) { return this.waiting(r.realmId).some(p => p.k === 'drop' && p.r === r); }

  /* at boot, from the database (after its audit) */
  load(realmId: string, s: CustodySave) {
    const m = this.of(realmId); m.clear();
    for (const npc of Object.keys(s.holds)) if (s.holds[npc].length) m.set(npc, s.holds[npc].map(live));
  }

  /* stays itself in an NPC's hands: a single thing off a character's body, one that lay there before (r.kept), or one with a
     maker. Gold, supplies and stacks are counted, not told apart; the kit an NPC was made with is the world's own */
  keeps(r: Remains, it: any) {
    const d = this.host.SF().ITEMS[it.id];
    return !!d && !d.stack && it.qty === 1 && !r.pile && !r.ship && !r.chest && (this.host.person(r.owner) || !!(r.kept && r.kept.includes(it.sid)) || !!it.creatorId);
  }
  /* what this NPC takes of the wanted items as themselves: off the body now, its own once the receipt is in. Returns the rest */
  take(r: Remains, t: Taker, wanted: any[], robbed: () => void): { rest: any[]; search: Search } {
    const search: Search = { told: false, robbed }, rest: any[] = [], base = this.host.rights(r); let n = 0;
    for (const it of wanted) {
      if (!this.keeps(r, it)) { rest.push(it); continue; }
      const m = this.of(r.realmId), mine = m.get(t.npc) || []; if (mine.length >= CUSTODY.perNpc) continue;
      const at: RightsAt = { ...base, npc: { id: t.npc, outlaw: t.outlaw, x: t.x, y: t.y }, reach: t.reach }, SF = this.host.SF();
      if (!npcRights(SF, { id: r.id, k: r.owner ? 'b' : 'c', o: r.owner ?? undefined, x: r.s.x, y: r.s.y }, at).ok) continue;
      const op = crypto.randomUUID();
      r.cont.items.splice(r.cont.items.indexOf(it), 1); this.host.taking('npc:' + op, r, structuredClone(it)); m.set(t.npc, mine.concat([it])); n++;
      this.push({ k: 'take', realmId: r.realmId, r, it, search, move: { k: 'take', op, npc: t.npc, body: r.id, sid: it.sid, seen: null, permit: b => npcRights(SF, b, at) } });
    }
    if (n) { this.host.changed(r); this.due(r.realmId); }
    return { rest, search };
  }
  /* the NPC died and this is its body: all it holds lies there */
  died(npc: string, r: Remains) {
    const m = this.of(r.realmId), items = m.get(npc); if (!items) return;
    m.delete(npc); const op = crypto.randomUUID();
    r.cont.items.push(...items); r.kept = (r.kept || []).concat(items.map(i => i.sid)); this.host.settling('npc:' + op, items);
    this.push({ k: 'drop', realmId: r.realmId, r, items, move: { k: 'drop', op, npc, body: { id: r.id, k: 'b', o: npc, x: r.s.x, y: r.s.y, s: r.s.sect, u: 0, n: r.name, it: [] } } });
    this.host.changed(r); this.due(r.realmId);
  }
  private push(p: Pending) { const l = this.line.get(p.realmId); if (l) l.push(p); else this.line.set(p.realmId, [p]); }

  /* these moves, the first in the realm's line, were answered by a transaction that committed */
  answered(realmId: string, moves: readonly Pending[], got: readonly Receipt[]) {
    this.line.set(realmId, this.waiting(realmId).filter(p => !moves.includes(p)));
    moves.forEach((p, i) => {
      const a = got[i], key = 'npc:' + p.move.op;
      this.host.settled(key);
      if (a.ok) {
        if (p.k === 'drop') { this.setAside(p, a.items); this.stats.dropped += p.items.length; return; }
        this.stats.taken++; if (a.crime && !p.search.told) { p.search.told = true; p.search.robbed(); }
        return;
      }
      this.stats.refused++; this.host.log('an NPC\'s move of an item was refused', { realm: realmId, move: p.k, npc: p.move.npc, body: p.r.id, items: p.k === 'take' ? [p.it.sid] : p.items.map(x => x.sid), why: a.why });
      if (p.k === 'take') this.undoTake(p, a.why, moves); else this.undoDrop(p);
    });
  }
  /* the take did not happen: back where it lay, out of the NPC's hands or off the body it died on since
     (that drop may be answered in the same batch, or still wait). An item the database
     already holds elsewhere is not laid down a second time */
  private undoTake(p: Pending & { k: 'take' }, why: string, batch: readonly Pending[]) {
    const m = this.of(p.realmId), mine = m.get(p.move.npc), left = mine && mine.filter(x => x !== p.it);
    if (left && left.length) m.set(p.move.npc, left); else if (left) m.delete(p.move.npc);
    for (const q of [...batch, ...this.waiting(p.realmId)]) if (q.k === 'drop' && q.items.includes(p.it)) this.offBody(q, [p.it]);
    if (why === 'the item is held twice') return;
    if (this.host.lying(p.r)) { p.r.cont.items.push(p.it); this.host.changed(p.r); } else this.host.lost(p.r, p.it);
  }
  /* the drop laid down only these: what the database kept back (held twice) is off the body again and in the NPC's hands */
  private setAside(p: Pending & { k: 'drop' }, laid: readonly GroundItem[]) {
    const back = p.items.filter(x => !laid.some(g => g[0] === x.sid)); if (!back.length) return;
    this.host.log('an NPC keeps what is held twice', { realm: p.realmId, npc: p.move.npc, body: p.r.id, items: back.map(x => x.sid) }); this.takeUp(p, back);
  }
  /* the drop did not happen: the NPC still holds it all, and its next death tries again */
  private undoDrop(p: Pending & { k: 'drop' }) {
    this.takeUp(p, p.items.slice());
  }
  private takeUp(p: Pending & { k: 'drop' }, items: any[]) {
    const m = this.of(p.realmId); this.offBody(p, items);
    if (items.length) m.set(p.move.npc, (m.get(p.move.npc) || []).concat(items));
  }
  private offBody(p: Pending & { k: 'drop' }, items: any[]) {
    p.items = p.items.filter(x => !items.includes(x)); p.r.cont.items = p.r.cont.items.filter((x: any) => !items.includes(x));
    p.r.kept = (p.r.kept || []).filter(s => !items.some(x => x.sid === s)); this.host.changed(p.r);
  }
}
const live = (g: GroundItem) => ({ ...(g[3] || {}), id: g[1], qty: g[2], sid: g[0] });
