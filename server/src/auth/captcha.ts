/* Anticheat audit 2026-12-18: an optional Cloudflare Turnstile check on email sign-up, sign-in and password reset, the doors a
   sign-in bot or an account farm uses. Off unless the host sets BOTH keys (Cloudflare dashboard → Turnstile → add a widget for the
   game's domain): TURNSTILE_SITE_KEY (public, sent to the browser in /api/config) and TURNSTILE_SECRET_KEY (a Fly secret). Turnstile
   works the same in every browser: Windows, Mac, Linux, iPhone, Android and the Steam Deck; most players never see a puzzle.
   Google / Apple / Discord sign-in is not checked here: those providers run their own bot checks.
   Do not ALSO switch on captcha in Supabase Auth: a Turnstile token is good once, and the server spends it here.
   The token is checked on the server against Cloudflare's siteverify endpoint with the player's address; a missing, used, expired
   or forged token is refused 400 captcha_failed; Cloudflare unreachable is refused 503 captcha_unavailable (a bot must not get
   in because Cloudflare is slow). docs/security/ANTICHEAT_2026-12-18.md. */
import { fail } from './guard';

export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const CAPTCHA_TOKEN = { type: 'string', minLength: 1, maxLength: 2048 } as const;   // Turnstile tokens are up to 2,048 characters

export interface CaptchaConfig { siteKey: string; secretKey: string; timeoutMs: number }
type Fetch = (url: string, init: { method: string; body: URLSearchParams; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

/* the two keys from the environment: both or neither (one alone is a mistake the host should hear about at start) */
export function captchaConfig(e: Record<string, string | undefined>): CaptchaConfig | null {
  const site = (e.TURNSTILE_SITE_KEY || '').trim(), secret = (e.TURNSTILE_SECRET_KEY || '').trim();
  if (!site && !secret) return null;
  if (!site || !secret) throw new Error('Cloudflare Turnstile needs both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY (or neither)');
  if (!/^[\w-]{8,100}$/.test(site)) throw new Error('TURNSTILE_SITE_KEY does not look like a Turnstile site key');
  return { siteKey: site, secretKey: secret, timeoutMs: 5000 };
}

export class Captcha {
  stats = { passed: 0, failed: 0, unavailable: 0 };
  constructor(public cfg: CaptchaConfig | null, public fetcher: Fetch = (globalThis.fetch as unknown as Fetch)) {}
  get on() { return !!this.cfg; }
  /* what the browser needs to draw the widget, or null when the check is off */
  public() { return this.cfg ? { provider: 'turnstile', siteKey: this.cfg.siteKey } : null; }
  /* resolves when the token is good (or the check is off); throws the HTTP refusal otherwise */
  async check(token: string | undefined, ip: string, action: 'login' | 'register' | 'recover' | 'guest') {
    if (!this.cfg) return;
    if (!token) { this.stats.failed++; throw fail(400, 'captcha_failed', 'Please complete the "I am human" check and try again.'); }
    const body = new URLSearchParams({ secret: this.cfg.secretKey, response: token }); if (ip) body.set('remoteip', ip);
    let r: any;
    try {
      const res = await this.fetcher(SITEVERIFY, { method: 'POST', body, signal: AbortSignal.timeout(this.cfg.timeoutMs) });
      if (!res.ok) throw new Error('siteverify ' + res.status);
      r = await res.json();
    } catch { this.stats.unavailable++; throw fail(503, 'captcha_unavailable', 'The "I am human" check could not be reached. Try again shortly.'); }
    /* a token made for another of our forms (action) is refused too, when the widget said which one */
    if (!r || r.success !== true || (r.action && r.action !== action)) { this.stats.failed++; throw fail(400, 'captcha_failed', 'The "I am human" check did not pass. Try again.'); }
    this.stats.passed++;
  }
}
