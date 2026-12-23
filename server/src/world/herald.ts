/* SBX-7 — herald adverts (docs/design/HERALD_ADVERTS.md, docs/server/HERALD.md). A player pays a town's crier, through the bank's
   counter, to cry a few words of theirs ("Fine blades at Halden's hall, north of Mynoc") whenever the crier has someone in earshot,
   for an hour, six hours or a day. Online only: a crier has no audience offline. The fee is a gold sink (journal category 'herald').
   The rules here are pure (no I/O, no clock of their own: callers pass `now`); the world owns the gold, the counter and the crier.
   Abuse guards: the text is cleaned like overhead speech, held to a length, refused if it carries a swear, a slur, a web address or
   shouting; one advert per account per town, three live per account, a pause between two hirings, six per town; the author sees
   their own adverts and may cancel them (no refund); a Game Master can read every advert with its author's account and remove any
   (gm/heralds.ts, audited); and the line is always introduced with the author's name, so it can never pass for the crier's own news.
   Saved with the world (game.world_state, key 'herald'), swept of lapsed adverts when restored and once a minute. A new advert is
   `pending` until the payer's own write (the fee and the 'herald' row in one transaction, as a guild charter's) commits: a world
   save never writes a pending advert, so a crash never keeps the fee without the advert or the advert without the fee (QA-018,
   campaign H). The pause between two hirings is saved with the row (`gap`), so a restart does not lift it (QA-018). */
import type { WorldSystem } from './living';

export const HERALD = {
  textMin: 8, textMax: 90,
  hours: [1, 6, 24] as readonly number[],
  fees: { 1: 50, 6: 225, 24: 700 } as Record<number, number>,   // gold; a small sink beside the repair and stable fees
  perWho: 3, perWhoTown: 1, perTown: 6, gapMs: 5 * 60_000, byMax: 30,
  sweepEvery: 60,   // seconds of simulation between sweeps (a pulse is PULSE_TICKS long, so this is a floor)
  every: 2,         // a crier's every Nth flavour call is an advert, when the town has any: the other calls keep their news
};

export interface Advert { id: number; town: string; at: number; exp: number; text: string; by: string; who: string; hours: number; pending?: string | null }   // pending: the payer's character, until its write commits
export interface HeraldBook { seq: number; ads: Advert[]; gap: Map<string, number> }

export const create = (): HeraldBook => ({ seq: 0, ads: [], gap: new Map() });

/* ---------- the words ---------- */
const BAD_CHARS = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿\ud800-\udfff]/gu;
/* what the crier is given: control and bidirectional characters out, one line, the quotation marks softened (the line is put in
   quotation marks by the crier), cut to textMax */
export function clean(s: unknown): string {
  if (typeof s !== 'string') return '';
  const t = s.replace(BAD_CHARS, ' ').replace(/[“”"]/g, "'").replace(/\s+/g, ' ').trim(), cps = Array.from(t);
  return cps.length > HERALD.textMax ? cps.slice(0, HERALD.textMax).join('').trimEnd() : t;
}
/* stems of words the crier will not cry (swears and slurs): STEMS match the start of a word, EXACT only a whole word, after the usual letter swaps. Short on
   purpose: a Game Master removes what slips through. */
const STEMS = ['fuck', 'shit', 'cunt', 'bitch', 'bastard', 'asshole', 'arsehole', 'wank', 'twat', 'whore', 'slut', 'nigg', 'retard', 'spastic', 'jizz', 'pussy', 'tranny', 'rapist', 'motherf'];
const EXACT = new Set(['dick', 'cock', 'prick', 'piss', 'fag', 'dyke', 'kike', 'chink', 'gook', 'paki', 'rape', 'nazi', 'hitler', 'cum', 'porn', 'sex', 'penis', 'vagina', 'boob', 'tits', 'kys']);   // whole words only ("cockatrice" is a beast)
const SWAP: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '+': 't', '8': 'b', '9': 'g' };
const fold = (s: string) => s.toLowerCase().replace(/[01!345@$7+89]/g, c => SWAP[c]).normalize('NFKD').replace(/[̀-ͯ]/g, '');
/* the reason the words are refused, or null */
export function wordsRefusal(text: string): string | null {
  if (text.length < HERALD.textMin) return `Give the crier at least ${HERALD.textMin} characters to cry.`;
  const letters = (text.match(/\p{L}/gu) || []).length;
  if (letters < HERALD.textMin - 2) return 'The crier cries words, not marks.';
  const folded = fold(text), words = folded.split(/[^a-z]+/).filter(Boolean);
  const joined = folded.replace(/\b([a-z])(?:[\s._*-]+(?=[a-z]\b))/g, '$1').replace(/([a-z])\1{2,}/g, '$1$1');   // "f u c k", "f.u.c.k", "fuuuck"
  const squashed = words.map(w => w.replace(/([a-z])\1{2,}/g, '$1$1'));
  for (const w of squashed.concat(joined.split(/[^a-z]+/).filter(Boolean))) { if (EXACT.has(w) || EXACT.has(w.replace(/(s|ed|ing)$/, ''))) return 'The crier will not cry such words.'; for (const s of STEMS) if (w.startsWith(s)) return 'The crier will not cry such words.'; }
  if (/(https?:|www\.|\.(com|net|org|io|gg|tv|me|ly|xyz)\b|@\w+\.\w)/i.test(text)) return 'The crier cannot cry a web address.';
  if (letters >= 12 && (text.match(/\p{Lu}/gu) || []).length > letters * 0.6) return 'The crier will not shout. Use plain capitals.';
  if (/(.)\1{5,}/u.test(text)) return 'The crier cannot cry that. Use words.';
  return null;
}

/* ---------- hiring ---------- */
export const fee = (hours: number): number | null => HERALD.fees[hours] ?? null;
export function sweep(b: HeraldBook, now: number): number { const n = b.ads.length; b.ads = b.ads.filter(a => a.exp > now); return n - b.ads.length; }

/* the reason a hiring is refused, or the clean advert text: nothing is changed */
export function hireCheck(b: HeraldBook, o: { town: string; towns: readonly string[]; who: string; by: string; text: unknown; hours: unknown; now: number }): { ok: true; text: string; hours: number; fee: number } | { ok: false; reason: string } {
  sweep(b, o.now);
  if (!o.towns.includes(o.town)) return { ok: false, reason: 'No crier cries from this town.' };
  const hours = typeof o.hours === 'number' ? o.hours : NaN, f = fee(hours);
  if (f === null) return { ok: false, reason: 'The crier cries for 1, 6 or 24 hours.' };
  const text = clean(o.text), why = wordsRefusal(text); if (why) return { ok: false, reason: why };
  if (!o.who || !o.by) return { ok: false, reason: 'An advert is cried under a name.' };
  if (b.ads.some(a => a.town === o.town && a.who === o.who)) return { ok: false, reason: 'The crier is crying your words here already. Wait for them to lapse or call them off.' };
  if (b.ads.filter(a => a.who === o.who).length >= HERALD.perWho) return { ok: false, reason: `You have ${HERALD.perWho} adverts out already. Call one off or wait for it to lapse.` };
  if (b.ads.filter(a => a.town === o.town).length >= HERALD.perTown) return { ok: false, reason: 'The crier has all the adverts here he can keep in his head. Try again when one has lapsed.' };
  const last = b.gap.get(o.who) ?? 0; if (o.now - last < HERALD.gapMs) return { ok: false, reason: `Give the crier ${Math.ceil((HERALD.gapMs - (o.now - last)) / 60_000)} min before the next advert.` };
  return { ok: true, text, hours, fee: f };
}
/* put the checked advert up (the gold is the caller's) */
export function hire(b: HeraldBook, o: { town: string; who: string; by: string; text: string; hours: number; now: number; pending?: string }): Advert {
  const a: Advert = { id: ++b.seq, town: o.town, at: o.now, exp: o.now + o.hours * 3_600_000, text: o.text, by: o.by.replace(BAD_CHARS, ' ').trim().slice(0, HERALD.byMax), who: String(o.who).slice(0, 64), hours: o.hours, pending: o.pending || null };
  b.ads.push(a); b.gap.set(o.who, o.now); if (b.gap.size > 2000) for (const [k, v] of b.gap) if (o.now - v > HERALD.gapMs) b.gap.delete(k);
  return a;
}
/* the payer's write: does it carry the herald row (an advert of its own not yet in the database)? settled: that write committed */
export const pendingFor = (b: HeraldBook, writer: string) => b.ads.some(a => a.pending === writer);
export function settled(b: HeraldBook, writer: string): number { let n = 0; for (const a of b.ads) if (a.pending === writer) { a.pending = null; n++; } return n; }
/* an author calls their own off, no refund; a Game Master (gm true) any */
export function cancel(b: HeraldBook, id: number, who: string, gm: boolean): { ok: true; ad: Advert } | { ok: false; reason: string } {
  const i = b.ads.findIndex(a => a.id === id); if (i < 0) return { ok: false, reason: 'That advert has lapsed already.' };
  const a = b.ads[i]; if (!gm && a.who !== who) return { ok: false, reason: 'That is not your advert to call off.' };
  b.ads.splice(i, 1); return { ok: true, ad: a };
}
/* what a player sees of their own adverts, with the time left; never anybody else's account */
export const mine = (b: HeraldBook, who: string, now: number) => b.ads.filter(a => a.who === who && a.exp > now).map(a => ({ id: a.id, town: a.town, text: a.text, left: Math.max(0, a.exp - now), hours: a.hours }));
export const countIn = (b: HeraldBook, town: string, now: number) => b.ads.filter(a => a.town === town && a.exp > now).length;

/* ---------- the crier's call ---------- */
export const callOf = (a: Advert) => `Hear ye! ${a.by} bids me cry: "${a.text}"`;
/* the call to make at the crier's k-th call in `town`, a third of them being the flavour turn (k % 3 === 2): on every HERALD.every-th
   flavour turn, the next live advert in turn; null: the crier makes his usual call */
export function callFor(b: HeraldBook, town: string, k: number, now: number): string | null {
  if (k % 3 !== 2) return null; const slot = Math.floor(k / 3); if (slot % HERALD.every !== HERALD.every - 1) return null;
  const live = b.ads.filter(a => a.town === town && a.exp > now).sort((x, y) => x.id - y.id); if (!live.length) return null;
  return callOf(live[Math.floor(slot / HERALD.every) % live.length]);
}

/* ---------- saving ---------- */
export function load(raw: any, towns: readonly string[], now: number): HeraldBook {   // a saved row is never pending
  const b = create(); if (!raw || typeof raw !== 'object') return b;
  b.seq = Number.isSafeInteger(raw.seq) && raw.seq >= 0 ? raw.seq : 0;
  const ids = new Set<number>();
  for (const p of Array.isArray(raw.ads) ? raw.ads : []) {
    if (!p || !Number.isSafeInteger(p.id) || p.id < 1 || ids.has(p.id) || !towns.includes(p.town) || !Number.isFinite(p.at) || !Number.isFinite(p.exp) || typeof p.who !== 'string' || typeof p.by !== 'string') continue;
    const text = clean(p.text); if (wordsRefusal(text) || !p.by.trim() || fee(p.hours) === null) continue;
    ids.add(p.id); b.seq = Math.max(b.seq, p.id);
    b.ads.push({ id: p.id, town: p.town, at: p.at, exp: Math.min(p.exp, p.at + p.hours * 3_600_000), text, by: p.by.replace(BAD_CHARS, ' ').trim().slice(0, HERALD.byMax), who: p.who.slice(0, 64), hours: p.hours });
  }
  /* the pause: the saved one (version 1 rows from before QA-018 have none), and at the least the time of each author's last advert
     still saved (a row from before that kept no gap); only what still holds */
  const pause = (who: unknown, at: unknown) => { if (typeof who !== 'string' || !who || !Number.isFinite(at) || now - (at as number) >= HERALD.gapMs || (at as number) > now + HERALD.gapMs) return; const w = who.slice(0, 64); b.gap.set(w, Math.max(b.gap.get(w) ?? 0, at as number)); };
  for (const g of Array.isArray(raw.gap) ? raw.gap.slice(0, 2000) : []) if (Array.isArray(g)) pause(g[0], g[1]);
  for (const a of b.ads) pause(a.who, a.at);
  sweep(b, now); return b;
}
/* the saved row. writer: the character whose write this is (its own pending advert goes with it); a world save (no writer) leaves
   every pending advert out. The pause goes with it, only what still holds. */
export const pack = (b: HeraldBook, writer?: string, now = Date.now()) => ({ seq: b.seq,
  ads: b.ads.filter(a => !a.pending || a.pending === writer).map(a => ({ id: a.id, town: a.town, at: a.at, exp: a.exp, text: a.text, by: a.by, who: a.who, hours: a.hours })),
  gap: [...b.gap].filter(([, at]) => now - at < HERALD.gapMs).map(([who, at]) => [who, at]) });

/* the living-world system (the notice boards' pattern): restore swept, a sweep a minute, the saved form */
export function heraldSystem(book: () => HeraldBook | null, towns: () => readonly string[], note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  let since = 0;
  return { key: 'herald', version: 1,
    restore(saved) {
      const b = book(); if (!b || !saved) return;
      if (saved.version !== 1) throw new Error('herald row: unknown version ' + saved.version);
      const l = load(saved.data, towns(), Date.now()); b.seq = l.seq; b.ads = l.ads; b.gap = l.gap; note('herald restored', { ads: b.ads.length });
    },
    pulse(dt) { since += dt; if (since < HERALD.sweepEvery) return; since = 0; const b = book(); if (b) sweep(b, Date.now()); },
    snapshot: (ctx?: { writer?: string }) => { const b = book(); return b ? pack(b, ctx && ctx.writer) : { seq: 0, ads: [], gap: [] }; } };
}
