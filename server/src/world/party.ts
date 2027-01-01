/* MP-08b — parties (docs/server/SOCIAL.md "Parties"). The old-school way: a leader invites another player in view, that player
   accepts within PARTY.inviteFor seconds, at most P.PARTY_MAX members. Members see each other's health and where they are, and a
   member who lets the party loot them ("loot" on) may be looted by any other member without a crime. Members beside the killer share the kill for the story's dungeon steps (quests.ts PARTY_KILL). Nothing else changes: an attack
   on a member is judged by the law as any other, there is no party chat (speech stays overhead, no chat window), and a party is not
   saved: a character that leaves the world leaves its party, except that one whose line dropped (a reload, a lost signal) keeps its
   place for PARTY.keepFor seconds from then (Member.away). Pure rules here (no clock, no sockets); World holds the realm's parties. */
import P = require('../../../shared/protocol');

export const PARTY = {
  inviteFor: 30,   // seconds an invitation stands
  inviteCd: 2,     // seconds between one character's invitations
  questNear: 20,   // metres: a member this near the one who struck the last blow shares the kill (quests.ts PARTY_KILL)
  keepFor: 300,    // seconds a member's place is kept after its line dropped (2026-12-30: a Greenhand's reload over 10 s ended the party)
  keepMin: 5,      // a place with less than this left is not kept: a veteran's body has stood the same five minutes in the world
  statusEvery: 40, // ticks between member status updates (2 s at 50 ms)
};

/* away: out of the world with its place kept until then; its name, since no actor carries it meanwhile */
export interface Member { id: string; loot: boolean; away?: { until: number; name: string } }
export interface Party { id: number; realmId: string; leader: string; members: Member[] }
export interface Invite { party: number; from: string; fromName: string; to: string; until: number }

export const LINES = {
  invited: (n: string) => `You invite ${n} to join your party.`,
  invitedYou: (n: string) => `${n} invites you to join their party.`,
  joined: (n: string) => `${n} joins the party.`,
  youJoined: (n: string) => `You join ${n}'s party.`,
  left: (n: string) => `${n} leaves the party.`,
  lost: (n: string) => `${n} has lost the connection. Their place in the party is kept for a few minutes.`,
  back: (n: string) => `${n} is back with the party.`,
  youLeft: 'You leave the party.',
  removed: (n: string) => `${n} is removed from the party.`,
  youRemoved: 'You are removed from the party.',
  leads: (n: string) => `${n} now leads the party.`,
  disbanded: 'Your party has disbanded.',
  declined: (n: string) => `${n} declines to join your party.`,
  lootOn: 'Your party may now loot your body.',
  lootOff: 'Your party may no longer loot your body.',
  greenhandLeft: 'You leave the party: a Greenhand may not party with criminals or murderers.',
};

/* GP-03 (gameplay audit 2026-12-17; owner 2026-12-17, no Greenhand in a party with a grey or red): when a member turns grey or red, the
   party's Greenhands leave it (their standing is kept; the others play on). bad(id): the member is a criminal or a murderer now;
   gh(id): the member is a Greenhand now. The ids that must leave, none when the party is lawful. */
export function greenhandsToDrop(p: Party, gh: (id: string) => boolean, bad: (id: string) => boolean): string[] {
  if (!p.members.some(m => bad(m.id))) return [];
  return p.members.filter(m => gh(m.id) && !bad(m.id)).map(m => m.id);
}

/* may `self` (in party `p`, or none) invite someone in `targetParty` (or none)? null when allowed */
export function inviteRefusal(p: Party | undefined, self: string, targetParty: Party | undefined): string | null {
  if (p && p.leader !== self) return 'Only the leader of your party can invite.';
  if (p && p.members.length >= P.PARTY_MAX) return `Your party is full (${P.PARTY_MAX}).`;
  if (targetParty) return targetParty === p ? 'They are already in your party.' : 'They are already in a party.';
  return null;
}

/* take a member out: leader is the new leader's id when the leader changed; ended when one member or none is left. The lead goes to the
   member longest in the party of those in the world, and to one whose place is only kept when nobody else is left: an absent leader can
   neither invite nor remove anyone */
export function dropMember(p: Party, id: string): { leader: string | null; ended: boolean } {
  p.members = p.members.filter(m => m.id !== id);
  if (p.members.length < 2) return { leader: null, ended: true };
  if (p.leader === id) { p.leader = (p.members.find(m => !m.away) || p.members[0]).id; return { leader: p.leader, ended: false }; }
  return { leader: null, ended: false };
}

/* may `looter` take from `owner`'s body without a crime because of their party? Both in one party and the owner allows it. */
export const partyLoots = (p: Party | undefined, owner: string, looter: string) => !!p && owner !== looter && p.members.some(m => m.id === looter) && p.members.some(m => m.id === owner && m.loot);
