/* Where a visitor came from (owner, 2026-12-26: "we need stats where they coming from and who they are"; docs/server/NEWCOMER_STEPS.md).
   Three coarse facts and nothing finer:
     · the site or app that led here, by its name only: the page says what its address or its referrer names (tools/web/steps.js),
       and here it becomes a known name, a plain host name, or "other". Never a full address;
     · the country, as Cloudflare states it. Believed only with the origin secret, like the address (ops/player-address.ts);
     · phone, tablet or computer, from the browser's own line. An iPad calls itself a Mac and counts as a computer. */
import type { FastifyRequest } from 'fastify';
import { ORIGIN_HEADER, originMatches } from './origin';

export interface Arrival { from: string; country: string | null; device: Device }
export type Device = 'phone' | 'tablet' | 'computer';
export const DIRECT = 'direct', WEBSITE = 'website', OTHER = 'other';

/* name → the words a link may carry (utm_source), the hosts (with their subdomains) and the Android apps. The first match wins */
const SITES: [string, string, string[]][] = [
  ['email', 'Email', ['newsletter', 'mail.google.com', 'mail.yahoo.com', 'outlook.live.com', 'outlook.office.com', 'mail.proton.me', 'poczta.onet.pl', 'poczta.wp.pl', 'com.google.android.gm']],
  ['youtube', 'YouTube', ['yt', 'youtube.com', 'youtu.be', 'youtube-nocookie.com', 'com.google.android.youtube']],
  ['discord', 'Discord', ['discord.com', 'discordapp.com', 'discord.gg', 'com.discord']],
  ['instagram', 'Instagram', ['ig', 'instagram.com', 'com.instagram.android']],
  ['threads', 'Threads', ['threads.net', 'threads.com', 'com.instagram.barcelona']],
  ['tiktok', 'TikTok', ['tiktok.com', 'com.zhiliaoapp.musically', 'com.ss.android.ugc.trill']],
  ['reddit', 'Reddit', ['reddit.com', 'redd.it', 'com.reddit.frontpage']],
  ['facebook', 'Facebook', ['fb', 'facebook.com', 'fb.com', 'messenger.com', 'com.facebook.katana', 'com.facebook.orca']],
  ['x', 'X', ['twitter', 'x.com', 't.co', 'twitter.com', 'com.twitter.android']],
  ['twitch', 'Twitch', ['twitch.tv', 'tv.twitch.android.app']],
  ['steam', 'Steam', ['steampowered.com', 'steamcommunity.com']],
  ['itch', 'itch.io', ['itch.io']],
  ['github', 'GitHub', ['github.com']],
  ['google', 'Google', ['com.google.android.googlequicksearchbox']],
  ['bing', 'Bing', ['bing.com']],
  ['duckduckgo', 'DuckDuckGo', ['duckduckgo.com']],
  [WEBSITE, 'our website', ['anniabreen.com']],
];
const LABEL = new Map<string, string>([...SITES.map(s => [s[0], s[1]] as [string, string]), [DIRECT, 'direct or unknown'], [OTHER, 'another link']]);
/* apps that open links inside themselves mostly send no referrer, but name themselves in the browser's line */
const IN_APP: [RegExp, string][] = [[/Instagram/, 'instagram'], [/Barcelona/, 'threads'], [/musical_ly|TikTok|BytedanceWebview|trill_/i, 'tiktok'], [/FBAN|FBAV|FB_IAB/, 'facebook'], [/\bDiscord\//, 'discord'], [/\bReddit\//, 'reddit'], [/Twitter for/, 'x']];

/* what the page said, as a name that is safe to keep and to show. Anyone may send anything here */
export function sourceOf(said: unknown, ua = ''): string {
  const s = typeof said === 'string' ? said.trim().toLowerCase().replace(/^www\./, '') : '';
  let r = !s ? DIRECT : LABEL.has(s) ? s : SITES.find(x => x[2].some(d => s === d || d.includes('.') && s.endsWith('.' + d)))?.[0];
  if (!r) r = /^(?:[a-z\d-]+\.)*google(?:\.[a-z]{2,3}){1,2}$/.test(s) ? 'google' : s.length <= 40 && /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/.test(s) ? s : OTHER;
  return r === DIRECT || r === WEBSITE ? IN_APP.find(x => x[0].test(ua))?.[1] ?? r : r;
}
export const sourceName = (from: string) => LABEL.get(from) ?? from;

export const deviceOf = (ua: string): Device => /iPad|Tablet/i.test(ua) || /Android/.test(ua) && !/Mobile/.test(ua) ? 'tablet' : /iPhone|iPod|Android|Mobile/.test(ua) ? 'phone' : 'computer';

/* two letters, or null: not through Cloudflare, or Cloudflare does not know (XX) or will not say (T1, the Tor network) */
export function countryOf(secret: string | null, headers: FastifyRequest['headers']): string | null {
  const c = headers['cf-ipcountry'];
  return secret && typeof c === 'string' && /^[A-Z]{2}$/.test(c) && c !== 'XX' && originMatches(secret, headers[ORIGIN_HEADER]) ? c : null;
}
const REGIONS = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'code' });
export const countryName = (c: string) => { try { return REGIONS.of(c) || c; } catch { return c; } };

export function arrivalOf(secret: string | null, req: Pick<FastifyRequest, 'headers'>, said: unknown): Arrival {
  const ua = String(req.headers['user-agent'] || '');
  return { from: sourceOf(said, ua), country: countryOf(secret, req.headers), device: deviceOf(ua) };
}
/* "Came from YouTube, Poland, on a phone." */
export function arrivalLine(a: { from: string | null; country: string | null; device: string | null }): string {
  if (!a.from) return '';
  return `${a.from === DIRECT ? 'Came directly, or by a link that does not say' : a.from === OTHER ? 'Came by another link' : 'Came from ' + sourceName(a.from)}${a.country ? '. Country: ' + countryName(a.country) : ''}${a.device ? `. On a ${a.device}` : ''}.`;
}
