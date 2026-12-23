/* MP-08c — guilds and guild wars, the old-school way (docs/server/GUILDS.md; owner 2026-12-11: guild wars fight freely in guarded
   towns, everything else as in the classic shard). Pure rules and state; no clock (times are epoch ms given by the caller), no
   sockets. World holds one Guilds per realm and does the telling; Living saves it as the realm's 'guilds' row.
     · Founding: at a bank counter the founder pays GUILD.foundCost gold and names the guild and its abbreviation (counter
       { op: 'charter' }); the guild's Charter Stone is registered there (the classic guildstone; it moves into a guild house once
       housing exists). The guild is `pending` until the founder's own write (gold and the guild row in one transaction) commits:
       a world save never writes a pending guild, so a crash can never keep the guild without the gold or the gold without the guild.
     · Members: a master (one), officers and members, each with an optional title the master sets. The master and officers invite a
       player in view who has no guild; the invitation stands GUILD.inviteFor seconds. Officers remove plain members, the master
       anyone. A member resigns at will; a master who resigns hands the guild to the senior officer (else the senior member), and the
       last member resigning ends the guild. The master may hand the mastery to another member.
     · Relations: the master declares war on, or offers an alliance to, another guild; that guild's master must accept. Either side
       ends a war or an alliance at once. A guild is never at war with an ally. Members of two guilds at war may fight anywhere,
       guarded towns included, without a crime, a murder count or the guards (shared/law.js atWar); harming anyone else is judged
       as always.
     · Names over heads: members carry "[ABBR]" after their name (a member may hide it); guildmates and allies are drawn green,
       enemies orange, criminals and murderers keep grey and red. No guild chat (owner rule: speech stays overhead). */
import P = require('../../../shared/protocol');

export const GUILD = {
  foundCost: P.GUILD_FOUND_COST,   // 5000 gold: about a dozen suits of plate at the smiths' prices (the classic deed cost the same in its economy)
  nameMin: 3, nameMax: 32, abbrMin: 1, abbrMax: 4, titleMax: 20, charterMax: 200,
  maxMembers: 100,
  maxRelations: 16,     // wars and alliances together, and offers made or received
  inviteFor: 30,        // seconds an invitation stands
  inviteCd: 2,          // seconds between one character's invitations
  offerFor: 3 * 24 * 3600 * 1000,   // ms a declaration or an alliance offer waits for the other master
  endCd: 10 * 60 * 1000,            // ms after a war ends before the same two guilds can be at war again (no flicker wars)
  linger: 120 * 1000,               // ms a war still stands for a member who left it, and for two guilds that ended it: the law's
                                    // aggression window, so leaving mid-fight never turns the enemy's lawful blows into crimes
  dipCd: 5,                         // seconds between one master's declarations, answers and withdrawals
  snubFor: 10 * 60 * 1000,          // ms before a refused declaration or offer may be made again to the same guild
  maxInbound: 16,                   // offers waiting on one guild (apart from its own wars, alliances and offers)
  maxGuilds: 500,                   // guilds in a realm: keeps the one saved row far below its 2 MB limit
  maxId: 1e9,
};
export type Rank = 'master' | 'officer' | 'member';
export type RelKind = 'war' | 'ally';
export const RANKS: Rank[] = ['master', 'officer', 'member'];
export interface Member { id: string; name: string; rank: Rank; title: string; show: boolean; at: number }
export interface Guild { id: number; name: string; abbr: string; charter: string; founded: number; founder: string; pending: string | null; members: Member[] }
export interface Offer { k: RelKind; from: number; to: number; at: number }
export interface Invite { guild: number; from: string; fromName: string; to: string; until: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* letters (any script), digits, spaces, apostrophes and hyphens; one space between words; the abbreviation letters and digits only */
const NAME = /^[\p{L}\p{N}][\p{L}\p{N}' -]*[\p{L}\p{N}]$/u, ABBR = /^[\p{L}\p{N}]+$/u;
/* letters that draw as nothing (Hangul fillers, the braille blank): never in a guild name or abbreviation */
const BLANK = /[\u115f\u1160\u3164\uffa0\u2800]/;
/* abbreviations that could pass for the staff */
const RESERVED = new Set(['GM', 'GMS', 'ADM', 'ADMN', 'MOD', 'MODS', 'DEV', 'DEVS', 'STAF', 'SEER', 'CNS']);
/* at most two combining marks on one letter (no towers of accents in titles and charters) */
const marks = (s: string) => s.replace(/(\p{M}{2})\p{M}+/gu, '$1');
// eslint-disable-next-line no-control-regex
const BAD = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿\ud800-\udfff]/gu;
const len = (s: string) => Array.from(s).length;
const key = (a: number, b: number) => a < b ? a + '|' + b : b + '|' + a;
const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s'-]+/g, '');

/* a guild name or abbreviation as typed, made into the stored form, or the reason it cannot be */
export function cleanName(raw: unknown): { ok: string } | { why: string } {
  const s = typeof raw === 'string' ? marks(raw.replace(BAD, '').normalize('NFKC')).replace(/\s+/g, ' ').trim() : '';
  if (BLANK.test(s)) return { why: 'A guild name has letters, digits, spaces, apostrophes and hyphens only.' };
  if (len(s) < GUILD.nameMin || len(s) > GUILD.nameMax) return { why: `A guild name is ${GUILD.nameMin} to ${GUILD.nameMax} letters long.` };
  if (!NAME.test(s) || /[' -]{2}/.test(s)) return { why: 'A guild name has letters, digits, spaces, apostrophes and hyphens only.' };
  return { ok: s };
}
export function cleanAbbr(raw: unknown): { ok: string } | { why: string } {
  const s = typeof raw === 'string' ? raw.replace(BAD, '').normalize('NFKC').trim().toUpperCase() : '';
  if (BLANK.test(s) || /\p{M}/u.test(s)) return { why: `An abbreviation is ${GUILD.abbrMin} to ${GUILD.abbrMax} letters or digits.` };
  if (RESERVED.has(s)) return { why: 'That abbreviation is kept for the realm\'s staff.' };
  if (len(s) < GUILD.abbrMin || len(s) > GUILD.abbrMax || !ABBR.test(s)) return { why: `An abbreviation is ${GUILD.abbrMin} to ${GUILD.abbrMax} letters or digits.` };
  return { ok: s };
}
export function cleanTitle(raw: unknown): string {
  const s = typeof raw === 'string' ? marks(raw.replace(BAD, '').normalize('NFKC')).replace(BLANK, '').replace(/\s+/g, ' ').trim() : '';
  return Array.from(s).slice(0, GUILD.titleMax).join('');
}
export function cleanCharter(raw: unknown): string {
  const s = typeof raw === 'string' ? marks(raw.replace(BAD, '').normalize('NFKC')).replace(BLANK, '').replace(/\s+/g, ' ').trim() : '';
  return Array.from(s).slice(0, GUILD.charterMax).join('');
}

export const LINES = {
  founded: (n: string, a: string) => `You found ${n} [${a}]. Its Charter Stone stands in the bank's registry.`,
  invited: (n: string) => `You invite ${n} to join your guild.`,
  invitedYou: (n: string, g: string) => `${n} invites you to join ${g}.`,
  declined: (n: string) => `${n} declines to join your guild.`,
  joined: (n: string) => `${n} joins the guild.`,
  youJoined: (g: string) => `You join ${g}.`,
  resigned: (n: string) => `${n} resigns from the guild.`,
  youResigned: (g: string) => `You resign from ${g}.`,
  removed: (n: string) => `${n} is removed from the guild.`,
  youRemoved: (g: string) => `You are removed from ${g}.`,
  ended: (g: string) => `${g} is no more.`,
  master: (n: string) => `${n} is now the guildmaster.`,
  rank: (n: string, r: Rank) => `${n} is now ${r === 'officer' ? 'an officer' : r === 'master' ? 'the guildmaster' : 'a member'}.`,
  title: (n: string, t: string) => t ? `${n} now bears the title "${t}".` : `${n} no longer bears a title.`,
  charter: 'The guild charter is rewritten.',
  showOn: 'Your guild abbreviation shows over your head.',
  showOff: 'Your guild abbreviation no longer shows over your head.',
  warOffer: (g: string) => `Your guild declares war on ${g}. Their guildmaster must accept.`,
  warOffered: (g: string) => `${g} declares war on your guild. Your guildmaster may accept.`,
  allyOffer: (g: string) => `Your guild offers ${g} an alliance.`,
  allyOffered: (g: string) => `${g} offers your guild an alliance. Your guildmaster may accept.`,
  atWar: (g: string) => `Your guild is at war with ${g}. Its members may fight yours anywhere, in town too, without crime.`,
  allied: (g: string) => `Your guild is allied with ${g}.`,
  peace: (g: string) => `The war with ${g} is over.`,
  allyEnd: (g: string) => `The alliance with ${g} is over.`,
  refusedOffer: (g: string, k: RelKind) => k === 'war' ? `${g} will not go to war.` : `${g} declines the alliance.`,
  withdrawn: (g: string, k: RelKind) => k === 'war' ? `The declaration of war on ${g} is withdrawn.` : `The alliance offer to ${g} is withdrawn.`,
};

/* what a member's page is told about its guild */
export interface View {
  id: number; name: string; abbr: string; charter: string; founded: number; pending: boolean; rank: Rank; show: boolean;
  members: { id: string; name: string; rank: Rank; title: string; on: boolean }[];
  allies: { id: number; name: string; abbr: string }[]; wars: { id: number; name: string; abbr: string }[];
  offers: { id: number; name: string; abbr: string; k: RelKind; dir: 'in' | 'out' }[];
}

export class Guilds {
  readonly byId = new Map<number, Guild>();
  private byMember = new Map<string, Guild>();
  private folded = new Map<string, number>();   // 'n:' + folded name and 'a:' + folded abbreviation → guild id (unique in the realm)
  readonly rel = new Map<string, RelKind>();
  offers: Offer[] = [];
  private ended = new Map<string, number>();     // pair → when its last war ended (ms)
  seq = 0;
  readonly invites = new Map<string, Invite>();  // by the invited character (not saved)
  private former = new Map<string, { g: number; until: number }>();   // a member who just left: its old guild's wars still stand for it (not saved)
  private snubs = new Map<string, number>();     // 'from>to:k' → when that offer was refused (not saved)
  constructor(private clock: () => number = Date.now) {}

  of(characterId: string): Guild | undefined { return this.byMember.get(characterId); }
  member(g: Guild, id: string): Member | undefined { return g.members.find(m => m.id === id); }
  relation(a: number, b: number): RelKind | undefined { return a === b ? undefined : this.rel.get(key(a, b)); }
  /* are these two characters in guilds at war with each other? (the law's atWar; a pending guild is at war with no one) */
  /* a war ended, or a member left one, less than GUILD.linger ago still counts: the law's aggression window, so nobody can leave a
     fight (resign, be removed, end the war) and turn the other side's lawful blows, the kill or the loot into crimes */
  atWar(a: string, b: string): boolean {
    const now = this.clock(), A = this.sides(a, now), B = this.sides(b, now);
    for (const x of A) for (const y of B) {
      if (x === y) continue; const k = key(x, y);
      if (this.rel.get(k) === 'war' || now - (this.ended.get(k) ?? -1e15) < GUILD.linger) return true;
    }
    return false;
  }
  private sides(id: string, now: number): number[] {
    const out: number[] = [], g = this.byMember.get(id), f = this.former.get(id);
    if (g) out.push(g.id); if (f) { if (f.until > now) { if (!g || g.id !== f.g) out.push(f.g); } else this.former.delete(id); }
    return out;
  }
  /* 'guild' (same guild), 'ally' or 'enemy' between two characters, or null */
  standing(a: string, b: string): 'guild' | 'ally' | 'enemy' | null {
    const ga = this.byMember.get(a), gb = this.byMember.get(b); if (!ga || !gb) return null;
    if (ga === gb) return 'guild'; const r = this.rel.get(key(ga.id, gb.id)); return r === 'war' ? 'enemy' : r === 'ally' ? 'ally' : null;
  }
  relationsOf(id: number): { id: number; k: RelKind }[] {
    const out: { id: number; k: RelKind }[] = [];
    for (const [k, v] of this.rel) { const [a, b] = k.split('|').map(Number); if (a === id) out.push({ id: b, k: v }); else if (b === id) out.push({ id: a, k: v }); }
    return out;
  }
  private load(id: number) { return this.relationsOf(id).length + this.offers.filter(o => o.from === id).length; }   // what a guild has taken on: inbound offers have their own cap (GUILD.maxInbound), so others cannot fill a guild's slots
  nameTaken(name: string, abbr: string): string | null {
    if (this.folded.has('n:' + fold(name))) return 'A guild of that name already exists.';
    if (this.folded.has('a:' + fold(abbr))) return 'Another guild already uses that abbreviation.';
    return null;
  }

  /* ---- founding ---- */
  /* may this character found a guild? (before the gold is taken) */
  foundRefusal(characterId: string, rawName: unknown, rawAbbr: unknown): { why: string } | { name: string; abbr: string } {
    if (this.byMember.has(characterId)) return { why: 'Resign from your guild before you found another.' };
    if (this.byId.size >= GUILD.maxGuilds) return { why: 'The registry holds no more charters in this realm.' };
    if (this.seq >= GUILD.maxId) return { why: 'The registry holds no more charters in this realm.' };
    const n = cleanName(rawName); if ('why' in n) return n;
    const a = cleanAbbr(rawAbbr); if ('why' in a) return a;
    const t = this.nameTaken(n.ok, a.ok); if (t) return { why: t };
    return { name: n.ok, abbr: a.ok };
  }
  found(founder: { id: string; name: string }, name: string, abbr: string, now: number): Guild {
    const g: Guild = { id: ++this.seq, name, abbr, charter: '', founded: now, founder: founder.id, pending: founder.id, members: [{ id: founder.id, name: founder.name.slice(0, 40), rank: 'master', title: '', show: true, at: now }] };
    this.index(g); return g;
  }
  /* the founder's write committed: the guild is real from now on */
  settled(founder: string): Guild[] { const out: Guild[] = []; for (const g of this.byId.values()) if (g.pending === founder) { g.pending = null; out.push(g); } return out; }
  pendingFor(founder: string): boolean { for (const g of this.byId.values()) if (g.pending === founder) return true; return false; }
  /* undo a founding (the command that made it was put back) */
  unfound(g: Guild) { this.drop(g); }

  /* ---- members ---- */
  inviteRefusal(g: Guild | undefined, self: string, target: string): string | null {
    if (!g) return 'You are not in a guild.';
    const me = this.member(g, self)!; if (me.rank === 'member') return 'Only the guildmaster and officers can invite.';
    if (this.byMember.has(target)) return this.byMember.get(target) === g ? 'They are already in your guild.' : 'They already belong to a guild.';
    if (g.members.length >= GUILD.maxMembers) return `Your guild is full (${GUILD.maxMembers}).`;
    return null;
  }
  join(g: Guild, who: { id: string; name: string }, now: number): string | null {
    if (this.byMember.has(who.id)) return 'You already belong to a guild.';
    if (!this.byId.has(g.id)) return 'That guild is no more.';
    if (g.members.length >= GUILD.maxMembers) return 'That guild is full.';
    g.members.push({ id: who.id, name: who.name.slice(0, 40), rank: 'member', title: '', show: true, at: now }); this.byMember.set(who.id, g);
    return null;
  }
  /* a member leaves (resigns or is removed). newMaster: who leads now when the master left; ended: the guild is gone */
  leave(g: Guild, id: string): { newMaster: Member | null; ended: boolean } {
    const was = this.member(g, id); if (!was) return { newMaster: null, ended: false };
    g.members = g.members.filter(m => m.id !== id); this.byMember.delete(id);
    if (this.relationsOf(g.id).some(r => r.k === 'war')) this.former.set(id, { g: g.id, until: this.clock() + GUILD.linger });
    if (!g.members.length) { this.drop(g); return { newMaster: null, ended: true }; }
    if (was.rank !== 'master') return { newMaster: null, ended: false };
    const next = g.members.filter(m => m.rank === 'officer').sort((x, y) => x.at - y.at)[0] || g.members.slice().sort((x, y) => x.at - y.at)[0];
    next.rank = 'master';
    return { newMaster: next, ended: false };
  }
  /* may `self` remove `target` from g? */
  removeRefusal(g: Guild, self: string, target: string): string | null {
    const me = this.member(g, self), t = this.member(g, target);
    if (!me) return 'You are not in that guild.';
    if (!t) return 'They are not in your guild.';
    if (self === target) return 'Resign instead.';
    if (me.rank === 'member' || (me.rank === 'officer' && t.rank !== 'member')) return me.rank === 'member' ? 'Only the guildmaster and officers can remove members.' : 'Officers can remove members only.';
    return null;
  }
  setRank(g: Guild, self: string, target: string, rank: Rank): string | null {
    const me = this.member(g, self), t = this.member(g, target);
    if (!me || me.rank !== 'master') return 'Only the guildmaster can change ranks.';
    if (!t) return 'They are not in your guild.';
    if (rank === 'master') { if (target === self) return 'You are already the guildmaster.'; t.rank = 'master'; me.rank = 'officer'; return null; }
    if (target === self) return 'Hand the guild to someone else first.';
    t.rank = rank; return null;
  }
  setTitle(g: Guild, self: string, target: string, title: string): string | null {
    const me = this.member(g, self), t = this.member(g, target);
    if (!me || me.rank !== 'master') return 'Only the guildmaster grants titles.';
    if (!t) return 'They are not in your guild.';
    t.title = title; return null;
  }

  /* ---- relations ---- */
  /* the master of `from` declares war on, or offers an alliance to, guild `to`. 'accepted': `to` had already offered the same */
  offer(from: Guild, to: Guild | undefined, k: RelKind, now: number): { why: string } | { done: 'offered' | 'accepted' } {
    if (!to || to === from) return { why: 'Choose another guild.' };
    if (from.pending || to.pending) return { why: from.pending ? 'Your charter is still being sealed. Try again in a moment.' : 'That guild is still being founded.' };
    const r = this.relation(from.id, to.id);
    if (r === k) return { why: k === 'war' ? `You are already at war with ${to.name}.` : `You are already allied with ${to.name}.` };
    if (r) return { why: r === 'war' ? `End the war with ${to.name} first.` : `End the alliance with ${to.name} first.` };
    if (k === 'war' && now - (this.ended.get(key(from.id, to.id)) ?? -1e15) < GUILD.endCd) return { why: 'That war has only just ended. Wait a while before declaring again.' };
    const theirs = this.offers.find(o => o.from === to.id && o.to === from.id && o.k === k);
    if (theirs) { this.offers = this.offers.filter(o => o !== theirs); this.rel.set(key(from.id, to.id), k); this.dropOffersBetween(from.id, to.id); return { done: 'accepted' }; }
    if (this.offers.some(o => o.from === from.id && o.to === to.id)) return { why: `Your guild already has an offer waiting with ${to.name}.` };
    if (now - (this.snubs.get(from.id + '>' + to.id + ':' + k) ?? -1e15) < GUILD.snubFor) return { why: `${to.name} refused that only a little while ago.` };
    if (this.load(from.id) >= GUILD.maxRelations) return { why: `Your guild has too many wars, alliances and offers (${GUILD.maxRelations}).` };
    if (this.relationsOf(to.id).length + this.offers.filter(o => o.from === to.id).length >= GUILD.maxRelations) return { why: `${to.name} cannot take on another war or alliance.` };
    if (this.offers.filter(o => o.to === to.id).length >= GUILD.maxInbound) return { why: `${to.name} has too many offers waiting.` };
    this.offers.push({ k, from: from.id, to: to.id, at: now }); return { done: 'offered' };
  }
  /* the master of `to` answers an offer from `from` */
  answer(to: Guild, from: Guild | undefined, k: RelKind, yes: boolean): string | null {
    const o = from ? this.offers.find(x => x.from === from.id && x.to === to.id && x.k === k) : undefined;
    if (!o || !from) return k === 'war' ? 'That guild has not declared war on yours.' : 'That guild has not offered an alliance.';
    this.offers = this.offers.filter(x => x !== o);
    if (!yes) this.snubs.set(from.id + '>' + to.id + ':' + k, this.clock());
    if (yes) { if (this.relation(to.id, from.id)) return 'Your guilds already stand in a relation: end it first.'; this.rel.set(key(to.id, from.id), k); this.dropOffersBetween(to.id, from.id); }
    return null;
  }
  /* withdraw your own offer */
  withdraw(from: Guild, to: Guild | undefined, k: RelKind): string | null {
    const o = to ? this.offers.find(x => x.from === from.id && x.to === to.id && x.k === k) : undefined;
    if (!o) return 'Your guild has no such offer waiting.';
    this.offers = this.offers.filter(x => x !== o); return null;
  }
  /* either side ends a war or an alliance at once */
  end(a: Guild, b: Guild | undefined, k: RelKind, now: number): string | null {
    if (!b || this.relation(a.id, b.id) !== k) return k === 'war' ? 'Your guild is not at war with that guild.' : 'Your guild is not allied with that guild.';
    this.rel.delete(key(a.id, b.id)); if (k === 'war') this.ended.set(key(a.id, b.id), now);
    return null;
  }
  private dropOffersBetween(a: number, b: number) { this.offers = this.offers.filter(o => !((o.from === a && o.to === b) || (o.from === b && o.to === a))); }
  /* offers older than GUILD.offerFor lapse; returns them so their guilds can be told */
  lapse(now: number): Offer[] {
    for (const [k, t] of this.ended) if (now - t > GUILD.endCd) this.ended.delete(k);
    for (const [k, t] of this.snubs) if (now - t > GUILD.snubFor) this.snubs.delete(k);
    for (const [k, f] of this.former) if (f.until <= now) this.former.delete(k);
    const old = this.offers.filter(o => now - o.at > GUILD.offerFor); if (old.length) this.offers = this.offers.filter(o => now - o.at <= GUILD.offerFor); return old;
  }

  view(g: Guild, self: string, online: (id: string) => boolean): View {
    const me = this.member(g, self), brief = (id: number) => { const o = this.byId.get(id); return { id, name: o ? o.name : '', abbr: o ? o.abbr : '' }; };
    const rels = this.relationsOf(g.id);
    return { id: g.id, name: g.name, abbr: g.abbr, charter: g.charter, founded: g.founded, pending: !!g.pending, rank: me ? me.rank : 'member', show: me ? me.show : true,
      members: g.members.map(m => ({ id: m.id, name: m.name, rank: m.rank, title: m.title, on: online(m.id) })),
      allies: rels.filter(r => r.k === 'ally').map(r => brief(r.id)), wars: rels.filter(r => r.k === 'war').map(r => brief(r.id)),
      offers: this.offers.filter(o => o.from === g.id || o.to === g.id).map(o => Object.assign(brief(o.from === g.id ? o.to : o.from), { k: o.k, dir: (o.from === g.id ? 'out' : 'in') as 'in' | 'out' })) };
  }
  /* every guild for the directory (to pick a guild for war or alliance): public facts only */
  directory(): { id: number; name: string; abbr: string; n: number }[] {
    return [...this.byId.values()].filter(g => !g.pending).sort((a, b) => a.name.localeCompare(b.name)).map(g => ({ id: g.id, name: g.name, abbr: g.abbr, n: g.members.length }));
  }

  private index(g: Guild) {
    this.byId.set(g.id, g); this.folded.set('n:' + fold(g.name), g.id); this.folded.set('a:' + fold(g.abbr), g.id);
    for (const m of g.members) this.byMember.set(m.id, g);
  }
  private drop(g: Guild) {
    this.byId.delete(g.id); if (this.folded.get('n:' + fold(g.name)) === g.id) this.folded.delete('n:' + fold(g.name)); if (this.folded.get('a:' + fold(g.abbr)) === g.id) this.folded.delete('a:' + fold(g.abbr));
    for (const m of g.members) if (this.byMember.get(m.id) === g) this.byMember.delete(m.id);
    for (const r of this.relationsOf(g.id)) { if (r.k === 'war') this.ended.set(key(g.id, r.id), this.clock()); this.rel.delete(key(g.id, r.id)); }
    this.offers = this.offers.filter(o => o.from !== g.id && o.to !== g.id);
    for (const [to, inv] of this.invites) if (inv.guild === g.id) this.invites.delete(to);
  }

  /* ---- the saved row ---- */
  /* writer: the character whose write this is (its own pending guild goes with it); a world save (no writer) leaves every pending
     guild out, and any relation or offer of one (they cannot have any) */
  pack(writer?: string) {
    const keep = (g: Guild) => !g.pending || g.pending === writer;
    const gs = [...this.byId.values()].filter(keep);
    const ids = new Set(gs.map(g => g.id));
    return { seq: this.seq,
      guilds: gs.map(g => ({ id: g.id, name: g.name, abbr: g.abbr, charter: g.charter, founded: g.founded, founder: g.founder, members: g.members.map(m => ({ ...m })) })),
      rel: [...this.rel].filter(([k]) => k.split('|').every(x => ids.has(Number(x)))).map(([k, v]) => [...k.split('|').map(Number), v]),
      offers: this.offers.filter(o => ids.has(o.from) && ids.has(o.to)).map(o => ({ ...o })),
      ended: [...this.ended].map(([k, t]) => [k, t]) };
  }
  /* back from the row: everything is checked; a malformed guild or member is dropped, never invented. Throws when the row is not a
     guilds row at all (Living then keeps it as 'guilds.rejected' and starts with no guilds). */
  unpack(data: any): { guilds: number; members: number; dropped: number } {
    this.byId.clear(); this.byMember.clear(); this.folded.clear(); this.rel.clear(); this.offers = []; this.ended.clear(); this.invites.clear(); this.seq = 0;
    if (!data || typeof data !== 'object' || !Array.isArray(data.guilds)) throw new Error('guilds row: no guilds');
    let dropped = 0, members = 0; const fin = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
    for (const raw of data.guilds) {
      const n = raw && cleanName(raw.name), a = raw && cleanAbbr(raw.abbr);
      if (!raw || !Number.isSafeInteger(raw.id) || raw.id < 1 || raw.id > GUILD.maxId || this.byId.size >= GUILD.maxGuilds || this.byId.has(raw.id) || !n || 'why' in n || !a || 'why' in a || n.ok !== raw.name || a.ok !== raw.abbr || this.nameTaken(n.ok, a.ok) || !Array.isArray(raw.members)) { dropped++; continue; }
      const ms: Member[] = [];
      for (const m of raw.members) {
        if (!m || typeof m.id !== 'string' || !UUID.test(m.id) || this.byMember.has(m.id) || ms.some(x => x.id === m.id) || !RANKS.includes(m.rank) || ms.length >= GUILD.maxMembers) { dropped++; continue; }
        ms.push({ id: m.id, name: typeof m.name === 'string' ? m.name.slice(0, 40) : '', rank: m.rank, title: cleanTitle(m.title), show: m.show !== false, at: fin(m.at) ? m.at : 0 });
      }
      if (!ms.length) { dropped++; continue; }
      const masters = ms.filter(m => m.rank === 'master'); for (const m of masters.slice(1)) m.rank = 'officer';
      if (!masters.length) ms.slice().sort((x, y) => (x.rank === 'officer' ? 0 : 1) - (y.rank === 'officer' ? 0 : 1) || x.at - y.at)[0].rank = 'master';
      const g: Guild = { id: raw.id, name: n.ok, abbr: a.ok, charter: cleanCharter(raw.charter), founded: fin(raw.founded) ? raw.founded : 0, founder: typeof raw.founder === 'string' ? raw.founder : '', pending: null, members: ms };
      this.index(g); members += ms.length;
    }
    this.seq = Math.max(Number.isSafeInteger(data.seq) && data.seq <= GUILD.maxId ? data.seq : 0, ...[...this.byId.keys()], 0);
    for (const r of Array.isArray(data.rel) ? data.rel : []) {
      if (!Array.isArray(r) || r.length !== 3 || !this.byId.has(r[0]) || !this.byId.has(r[1]) || r[0] === r[1] || (r[2] !== 'war' && r[2] !== 'ally')) { dropped++; continue; }
      this.rel.set(key(r[0], r[1]), r[2]);
    }
    for (const o of Array.isArray(data.offers) ? data.offers : []) {
      if (this.offers.length >= GUILD.maxGuilds * 4 || !o || (o.k !== 'war' && o.k !== 'ally') || !this.byId.has(o.from) || !this.byId.has(o.to) || o.from === o.to || !fin(o.at) || this.relation(o.from, o.to) || this.offers.some(x => x.from === o.from && x.to === o.to)) { dropped++; continue; }
      this.offers.push({ k: o.k, from: o.from, to: o.to, at: o.at });
    }
    for (const e of (Array.isArray(data.ended) ? data.ended : []).slice(-GUILD.maxGuilds * 4)) if (Array.isArray(e) && typeof e[0] === 'string' && /^\d+\|\d+$/.test(e[0]) && fin(e[1])) this.ended.set(e[0], e[1]);
    return { guilds: this.byId.size, members, dropped };
  }
}

/* the living system: one row per realm (key 'guilds'). The founder's write carries its pending guild (ctx.writer); nothing to pulse. */
export function guildsSystem(guilds: () => Guilds | null, note: (what: string, extra: Record<string, unknown>) => void = () => {}) {
  return { key: 'guilds', version: 1,
    restore(saved: { version: number; data: any } | null) {
      const g = guilds(); if (!g) return;
      if (!saved) { g.unpack({ guilds: [] }); return; }
      if (saved.version !== 1) throw new Error('guilds row: unknown version ' + saved.version);
      note('guilds restored', g.unpack(saved.data));
    },
    snapshot: (ctx?: { writer?: string }) => { const g = guilds(); return g ? g.pack(ctx && ctx.writer) : { seq: 0, guilds: [], rel: [], offers: [], ended: [] }; } };
}

/* the guild message: shapes are checked by shared/protocol.js; here only what needs the rules */
export type GuildCmd = { op: string; nid?: number; id?: string; rank?: Rank; title?: string; text?: string; on?: boolean; g?: number; k?: RelKind; yes?: boolean };
export const isRank = (r: unknown): r is Rank => RANKS.includes(r as Rank);
export { P };
