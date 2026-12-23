/* MP-08d — the help menu: page a Game Master, report a player, and the self-help journey for the stuck (docs/server/HELP.md).
   The classic way: a player files one page at a time with a category and a few words; the server snapshots what it saw (where
   the character stands, who was reported, the overhead lines that player's own page was shown in the last minutes) into the
   queue (game.help_pages, gm/pages.ts); Game Masters claim, go to and close pages. Nothing the player could not see goes in:
   the heard lines are only those the server already sent to that page (an ignored speaker's lines were never sent).
   This module is pure (no I/O): the rules, limits and the heard-line log. */
import P = require('../../../shared/protocol');

export const HELP = {
  cats: P.HELP_CATS as readonly string[],
  textMax: P.HELP_TEXT_MAX as number,
  textMin: 8,                         // a page other than "stuck" says what is wrong in a few words
  pageGapMs: 120_000,                 // one new page per account every 2 minutes (a cancelled one counts)
  perDay: 10,                         // pages one account may file in 24 hours (self-help journeys are not counted)
  stuckWaitS: P.HELP_STUCK_WAIT as number,
  stuckHours: P.HELP_STUCK_HOURS as number,
  stuckMoveTiles: 0.75,               // moving further than this from where the wait began gives it up
  outOfCombatS: 120,                  // the self-help journey needs two minutes out of combat (the logout rule's measure)
  heardMax: 30,                       // lines kept per character
  heardMs: 5 * 60_000,                // and only from the last 5 minutes
  noteMax: 1000, replyMax: 240,
};
export const CAT_NAMES: Record<string, string> = { stuck: 'Stuck', harass: 'Report a player', bug: 'Bug', other: 'Other' };

/* text as it is kept: control characters out, spaces collapsed, at most max characters */
export const cleanText = (s: unknown, max: number) => typeof s === 'string' ? Array.from(s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ud800-\udfff]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trimEnd() : '';

/* a page as asked for: the reason it is refused, or null. `recent` is the account's pages in the last 24 hours (newest first). */
export function pageRefusal(p: { cat: string; text: string; about?: string | null; self: string; aboutKnown: boolean }, open: boolean, recent: { at: number }[], now: number): string | null {
  if (!HELP.cats.includes(p.cat)) return 'Choose what the page is about.';
  if (open) return 'You already have a page waiting. Cancel it first, or wait for a Game Master.';
  if (p.cat !== 'stuck' && p.text.length < HELP.textMin) return 'Say in a few words what is wrong.';
  if (p.cat === 'harass' && !p.about && p.text.length < 8) return 'Say who it is and what happened.';
  if (p.about) {
    if (p.about === p.self) return 'You cannot report yourself.';
    if (!p.aboutKnown) return 'That person is not in this realm now. Describe them in the page instead.';
  }
  if (recent.length && now - recent[0].at < HELP.pageGapMs) return 'You paged a moment ago. Wait a little before paging again.';
  if (recent.filter(r => now - r.at < 86_400_000).length >= HELP.perDay) return `You have paged ${HELP.perDay} times today. A Game Master will read what you sent.`;
  return null;
}

/* the self-help journey ("I am stuck"): may it start? lastAt: the account's last journey (ms), or null */
export interface StuckState { ghost: boolean; criminal: boolean; sinceCombatS: number; rooted: boolean; inWorld: boolean; heavy?: boolean; upstairs?: boolean }
export function stuckRefusal(s: StuckState, lastAt: number | null, now: number): string | null {
  if (!s.inWorld) return 'Not in the world.';
  if (s.ghost) return 'A ghost can return to its shrine: wait a moment, then choose to return.';
  if (s.upstairs) return 'You are upstairs in a building: walk down the stairs.';
  if (lastAt !== null && now - lastAt < HELP.stuckHours * 3_600_000) {
    const h = Math.ceil((HELP.stuckHours * 3_600_000 - (now - lastAt)) / 3_600_000);
    return `You can be helped to a town once every ${HELP.stuckHours} hours (again in about ${h} h). Page a Game Master instead.`;
  }
  if (s.criminal) return 'Criminals cannot be helped to a town. Wait until you are no longer grey.';
  if (s.sinceCombatS < HELP.outOfCombatS) return 'You have fought too recently. Wait two minutes out of combat.';
  if (s.rooted) return 'You cannot move. Wait until you are free.';
  if (s.heavy) return 'You are carrying too much to be helped to a town.';
  return null;
}

/* the overhead lines one page was shown, newest last: a bounded ring by count and age (the gateway adds to it in Gateway.say) */
export interface Heard { at: number; id: string; name: string; t: string }
export function hear(log: Heard[], line: Heard, now: number) {
  log.push(line);
  while (log.length > HELP.heardMax || (log.length && now - log[0].at > HELP.heardMs)) log.shift();
}
/* what goes into a page: the lines from the last HELP.heardMs, with their time as ISO text */
export const heardFor = (log: Heard[] | undefined, now: number) => (log || []).filter(l => now - l.at <= HELP.heardMs).map(l => ({ at: new Date(l.at).toISOString(), id: l.id, name: l.name, t: l.t }));

/* the page a player is shown (never the GM's note or who claimed it) */
export interface PageRow { id: number | string; category: string; status: string; created_at: Date | string; about_name?: string | null }
export const pageView = (r: PageRow | null) => r ? { id: Number(r.id), cat: r.category, status: r.status, at: new Date(r.created_at).toISOString(), ...(r.about_name ? { about: r.about_name } : {}) } : null;
