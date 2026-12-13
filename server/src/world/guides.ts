/* UOR-9c — Greenhand guides (docs/server/GUIDES.md): the classic companion programme under our own name.
   A Game Master appoints a trusted player's account as a guide (gm/guides.ts). A Greenhand who wants a hand calls for a guide
   from the Help window with a few words; every guide online in the realm sees the call, one takes it and the Greenhand is told
   who is coming. A guide may step once to the Greenhand's side (out of combat, innocent, not over the carrying limit, never into a
   dungeon level, an upper floor, a ship's deck or a house the guide may not enter) and may step back to where they were within
   GUIDE.returnMs, so the help is never free travel. Calls are live only (in memory): a call ends when the Greenhand leaves the
   world, withdraws it, the guide finishes it, or after GUIDE.callTtlMs. A guide who leaves puts the call back for another.
   This module is pure (no I/O, time passed in): the rules and the desk. The gateway runs it; the world moves the characters. */
import P = require('../../../shared/protocol');

export const GUIDE = {
  textMax: P.GUIDE_TEXT_MAX as number,   // a few words: what the Greenhand needs
  callTtlMs: 15 * 60_000,                // a call nobody takes or finishes ends after this
  callGapMs: 120_000,                    // one new call per Greenhand character every 2 minutes (a withdrawn one counts)
  perHour: 6,                            // calls one character may make in an hour
  returnMs: 10 * 60_000,                 // after stepping to a Greenhand, the guide may step back within this
  stepsPerHour: 4,                       // steps to a Greenhand one guide may take in an hour (help, not a travel service)
  outOfCombatS: 120,                     // stepping either way needs two minutes out of combat (the logout rule's measure)
  listMax: 20,                           // calls shown to a guide at once (oldest first)
};

export const LINES = {
  notGreenhand: 'Only a Greenhand may call for a guide. Page a Game Master instead.',
  hasCall: 'You already have a call waiting. Withdraw it first.',
  gap: 'You called a moment ago. Wait a little before calling again.',
  hour: `You have called ${GUIDE.perHour} times this hour. A guide or a Game Master will find you.`,
  noCall: 'You have no call waiting.',
  notGuide: 'You are not a guide.',
  guideGreenhand: 'A Greenhand cannot guide others yet.',
  guideGrey: 'A criminal or a murderer cannot answer a call.',
  guideGhost: 'A ghost cannot answer a call.',
  own: 'That call comes from your own account.',
  gone: 'That call is no longer waiting.',
  taken: 'Another guide has already taken that call.',
  holding: 'You already guide someone. Finish that first.',
  noHeld: 'You are not guiding anyone.',
  wentAlready: 'You have already stepped to this Greenhand once.',
  stepsHour: 'You have stepped to Greenhands often this hour. Walk to this one.',
  noReturn: 'There is no place to step back to.',
  fought: 'You have fought too recently. Wait two minutes out of combat.',
  heavy: 'You are carrying too much to step there.',
  rooted: 'You cannot move. Wait until you are free.',
  standard: 'You bear a town\'s standard: walk.',
  upstairs: 'You are upstairs in a building: walk down first.',
  aboard: 'You are on a ship\'s deck: step ashore first.',
  ghPocket: 'They are down a dungeon level. Walk there, or meet them when they come up.',
  ghUpstairs: 'They are upstairs in a building. Ask them to come down.',
  ghAboard: 'They are aboard a ship. Meet them ashore.',
  ghElsewhere: 'They are in another realm.',
  noPlace: 'There is no place to stand beside them.',
};

/* what the world says about a character for these rules */
export interface GuideFacts {
  realmId: string; x: number; y: number; ghost: boolean; criminal: boolean; murderer: boolean; sinceCombatS: number; rooted: boolean;
  heavy: boolean; upstairs: boolean; pocket: boolean; aboard: boolean; standard: boolean; greenhand: boolean; guide: boolean;
}

/* may this character call? */
export function callRefusal(f: GuideFacts | null, hasCall: boolean, recent: number[], now: number): string | null {
  if (!f) return 'Not in the world.';
  if (!f.greenhand) return LINES.notGreenhand;
  if (hasCall) return LINES.hasCall;
  if (recent.length && now - recent[recent.length - 1] < GUIDE.callGapMs) return LINES.gap;
  if (recent.filter(t => now - t < 3_600_000).length >= GUIDE.perHour) return LINES.hour;
  return null;
}
/* may this character answer calls at all (take, and see the list)? */
export function guideRefusal(f: GuideFacts | null): string | null {
  if (!f) return 'Not in the world.';
  if (!f.guide) return LINES.notGuide;
  if (f.greenhand) return LINES.guideGreenhand;
  if (f.criminal || f.murderer) return LINES.guideGrey;
  if (f.ghost) return LINES.guideGhost;
  return null;
}
/* may the guide step (to the Greenhand, or back)? The guide's own state; `to` is the Greenhand when stepping to them */
export function stepRefusal(g: GuideFacts, to: GuideFacts | null): string | null {
  const why = guideRefusal(g); if (why) return why;
  if (g.sinceCombatS < GUIDE.outOfCombatS) return LINES.fought;
  if (g.rooted) return LINES.rooted;
  if (g.heavy) return LINES.heavy;
  if (g.standard) return LINES.standard;
  if (g.upstairs) return LINES.upstairs;
  if (g.aboard) return LINES.aboard;
  if (to) {
    if (to.realmId !== g.realmId) return LINES.ghElsewhere;
    if (to.pocket) return LINES.ghPocket;
    if (to.upstairs) return LINES.ghUpstairs;
    if (to.aboard) return LINES.ghAboard;
  }
  return null;
}

export interface Call {
  id: number; realmId: string; gh: string; ghAccount: string; ghName: string; text: string; at: number; until: number;
  guide: string | null; guideAccount: string | null; guideName: string | null; went: boolean;
}
export interface Back { realmId: string; x: number; y: number; until: number }

/* the desk: every live call, who holds which, and the guides' ways back */
export class GuideDesk {
  private seq = 0;
  readonly calls = new Map<number, Call>();
  private byGh = new Map<string, number>();
  private byGuide = new Map<string, number>();
  private made = new Map<string, number[]>();   // character → when it called (the last hour)
  readonly backs = new Map<string, Back>();      // guide character → where it stepped from
  private steps = new Map<string, number[]>();   // guide account → when it stepped to a Greenhand (the last hour)
  stepsOf(account: string, now: number) { const l = (this.steps.get(account) || []).filter(t => now - t < 3_600_000); if (l.length) this.steps.set(account, l); else this.steps.delete(account); return l.length; }

  callOf(gh: string) { const id = this.byGh.get(gh); return id ? this.calls.get(id) || null : null; }
  heldBy(guide: string) { const id = this.byGuide.get(guide); return id ? this.calls.get(id) || null : null; }
  recent(gh: string, now: number) { const l = (this.made.get(gh) || []).filter(t => now - t < 3_600_000); if (l.length) this.made.set(gh, l); else this.made.delete(gh); return l; }

  /* file a call (the caller checked callRefusal) */
  call(o: { realmId: string; gh: string; ghAccount: string; ghName: string; text: string }, now: number): Call {
    const c: Call = { id: ++this.seq, realmId: o.realmId, gh: o.gh, ghAccount: o.ghAccount, ghName: o.ghName, text: o.text, at: now, until: now + GUIDE.callTtlMs, guide: null, guideAccount: null, guideName: null, went: false };
    this.calls.set(c.id, c); this.byGh.set(o.gh, c.id);
    const l = this.recent(o.gh, now); l.push(now); this.made.set(o.gh, l);
    return c;
  }
  /* take a waiting call: the call, or the reason it cannot be taken */
  take(id: number, g: { id: string; account: string; name: string; realmId: string }): Call | { why: string } {
    const c = this.calls.get(id);
    if (!c || c.realmId !== g.realmId) return { why: LINES.gone };
    if (c.ghAccount === g.account) return { why: LINES.own };
    if (c.guide === g.id) return c;
    if (c.guide) return { why: LINES.taken };
    if (this.byGuide.has(g.id)) return { why: LINES.holding };
    c.guide = g.id; c.guideAccount = g.account; c.guideName = g.name; this.byGuide.set(g.id, c.id);
    return c;
  }
  /* a call is over (finished, withdrawn, expired, its Greenhand gone): removed; the guide keeps its way back */
  end(c: Call) {
    this.calls.delete(c.id); if (this.byGh.get(c.gh) === c.id) this.byGh.delete(c.gh);
    if (c.guide && this.byGuide.get(c.guide) === c.id) this.byGuide.delete(c.guide);
  }
  /* the guide lets go of a call it holds (left the world, lost the standing): the call waits again for another guide */
  release(c: Call) {
    if (c.guide && this.byGuide.get(c.guide) === c.id) this.byGuide.delete(c.guide);
    c.guide = null; c.guideAccount = null; c.guideName = null; c.went = false;
  }
  /* the guide stepped to the Greenhand: once per call, and the way back is kept */
  stepped(c: Call, from: Back, now: number) { c.went = true; this.backs.set(c.guide!, from); const l = this.steps.get(c.guideAccount!) || []; l.push(now); this.steps.set(c.guideAccount!, l); }
  backOf(guide: string, now: number) { const b = this.backs.get(guide); if (b && b.until <= now) { this.backs.delete(guide); return null; } return b || null; }
  /* a character leaves the world: its own call ends, a call it guides waits again, its way back is gone */
  leave(id: string): { ended: Call | null; released: Call | null } {
    const own = this.callOf(id); if (own) this.end(own);
    const held = this.heldBy(id); if (held) this.release(held);
    this.backs.delete(id);
    return { ended: own, released: held };
  }
  /* calls and ways back past their time */
  expire(now: number): Call[] {
    const out: Call[] = [];
    for (const c of this.calls.values()) if (c.until <= now) { this.end(c); out.push(c); }
    for (const [k, b] of this.backs) if (b.until <= now) this.backs.delete(k);
    for (const k of this.made.keys()) this.recent(k, now);
    for (const k of this.steps.keys()) this.stepsOf(k, now);
    return out;
  }
  /* the calls a realm's guides see: oldest first */
  open(realmId: string) { return [...this.calls.values()].filter(c => c.realmId === realmId).sort((a, b) => a.at - b.at).slice(0, GUIDE.listMax); }
}

/* the Greenhand's view of its own call */
export const callView = (c: Call | null, now: number) => c ? { id: c.id, status: c.guide ? 'coming' : 'waiting', ...(c.guideName ? { guide: c.guideName } : {}), left: Math.max(0, Math.ceil((c.until - now) / 1000)) } : null;
/* a guide's view of one call in the list (where the Greenhand stands comes from the world: `where`) */
export const listView = (c: Call, where: { x: number; y: number; near: string } | null, now: number) => ({ id: c.id, name: c.ghName, text: c.text, ...(where ? { at: [Math.round(where.x), Math.round(where.y)], near: where.near } : {}),
  taken: !!c.guide, left: Math.max(0, Math.ceil((c.until - now) / 1000)) });
