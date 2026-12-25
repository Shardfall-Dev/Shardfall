/* A new account's password (2026-12-23): the one that works is the one chosen by whoever opened the confirmation e-mail.

   Supabase Auth keeps the first password it was given for an address until that address is confirmed; a later sign-up only sends the
   e-mail again. So a sign-up here carries a tag made from its own flow (user_metadata.signup), which Supabase stores only when it
   makes the user. The callback runs in the browser that holds the flow, so there:
     the tag is this flow's     → this sign-up made the user, its password was typed here: signed in, as always
     'choose:' + tag, or other  → an unfinished sign-up stood in the way: the player chooses the password now (as after a reset link)
   With the service key an unfinished sign-up is also settled before the e-mail goes out: the same password again keeps it, a
   different one is replaced by a random one nobody knows (app_metadata.signup_held, which only the service key can write). Then
   nothing typed earlier works, also when the e-mail is opened on another device. That happens once per user: a new password also
   resets Supabase's wait between two e-mails to one address. Confirmed users are left alone.
   An address with a finished account (2026-12-24): the page says the same as for a new one, and the account's owner is told by e-mail,
   with a link to choose a new password. The account itself is not changed.
   Without SUPABASE_SERVICE_ROLE_KEY all of this is off: sign-up, the callback and the reset link behave as before this file. */
import crypto = require('node:crypto');
import { randomToken } from './crypto';
import { AuthError, type AuthSession, type AuthUser, type SupabaseAuth } from './supabase';

const TAG = 'signup', HELD = 'signup_held', CHOOSE = 'choose:', JUST_CONFIRMED_MS = 3600_000;   // a flow lives an hour (Sessions.createFlow)
export const tagOf = (verifier: string) => crypto.createHash('sha256').update('shardfall/signup/v1:' + verifier).digest('hex').slice(0, 32);
const nobodys = () => randomToken(32) + 'aA1!';   // random, and past any "letters, digits and symbols" rule of the project
/* metadata from an earlier sign-up goes, the name typed now stays */
const cleared = (u: AuthUser, tag: string, displayName?: string) => ({ ...Object.fromEntries(Object.keys(u.user_metadata || {}).map(k => [k, null])), ...(displayName ? { display_name: displayName } : {}), [TAG]: tag });

export interface SignUp { email: string; password: string; displayName?: string; redirectTo: string; verifier: string; challenge: string }
type Log = { warn(o: object, m: string): void };
/* a step that is taken only for some addresses failed: under this code, so that the page never words it (auth/routes.ts) */
const quietly = async <T>(step: Promise<T>): Promise<T> => { try { return await step; } catch (e) { throw new AuthError(409, 'not_settled', 'a step for this address failed: ' + (e as AuthError).code); } };

/* → the id of the Supabase user (for an address that has an account Supabase answers a made-up one, tag and all) */
export async function signUp(auth: SupabaseAuth, s: SignUp, log: Log): Promise<string | null> {
  if (!auth.hasServiceKey) {   // switched off: exactly the sign-up from before
    const r = await auth.signUp(s.email, s.password, s.redirectTo, s.challenge, s.displayName ? { display_name: s.displayName } : {});
    return r?.user?.id || r?.id || null;
  }
  const tag = tagOf(s.verifier), send = () => auth.signUp(s.email, s.password, s.redirectTo, s.challenge, { ...(s.displayName ? { display_name: s.displayName } : {}), [TAG]: tag });
  let old: AuthUser | null = null;
  try { old = await auth.adminFindByEmail(s.email); } catch (e) { log.warn({ code: (e as AuthError).code }, 'sign-up: the address could not be looked up first'); }
  if (old && !old.email_confirmed_at && await quietly(standing(auth, s, old)) === 'other') await quietly(hold(auth, old, tag, s.displayName));   // fails: the sign-up fails before an e-mail is sent
  let made = await send();   // also for a finished account, where it does nothing: a password that is too weak is refused for every address alike
  const user = (): AuthUser | null => made?.user || (made?.id ? made : null);
  const u = user(), has = u?.user_metadata?.[TAG];
  if (old?.email_confirmed_at || (u && Array.isArray(u.identities) && !u.identities.length)) {   // finished: Supabase answers a made-up user without identities and sends nothing
    await quietly(auth.recover(s.email, s.redirectTo, s.challenge)); return u?.id || null;
  }
  if (u && has !== tag && has !== CHOOSE + tag) {   // an unfinished sign-up: this flow takes it over
    try {
      const st = await standing(auth, s, u);
      if (st === 'other') { await hold(auth, u, tag, s.displayName); made = await quietly(send()); }   // it could not be looked up above, or was made in between; the new password voids the e-mail just sent
      else await auth.adminUpdateUser(u.id, { user_metadata: cleared(u, st === 'held' ? CHOOSE + tag : tag, s.displayName) });
    } catch (e) { log.warn({ code: (e as AuthError).code }, 'sign-up: an unfinished earlier one could not be settled; the callback still asks for a password'); }
  }
  return user()?.id || null;
}

/* "Forgot your password?": a reset link confirms the address too, so an unconfirmed user is held before the link is sent */
export async function beforeReset(auth: SupabaseAuth, email: string, verifier: string, log: Log) {
  if (!auth.hasServiceKey) return;
  let u: AuthUser | null = null;
  try { u = await auth.adminFindByEmail(email); } catch (e) { log.warn({ code: (e as AuthError).code }, 'reset: the address could not be looked up first'); return; }
  if (u && !u.email_confirmed_at && u.app_metadata?.[HELD] !== true) await hold(auth, u, tagOf(verifier));   // fails: no link is sent
}

/* the password an unconfirmed user has: nobody's (held), the one typed now, or another */
async function standing(auth: SupabaseAuth, s: SignUp, u: AuthUser): Promise<'held' | 'same' | 'other'> {
  return u.app_metadata?.[HELD] === true ? 'held' : await samePassword(auth, s) ? 'same' : 'other';
}
const hold = (auth: SupabaseAuth, u: AuthUser, tag: string, displayName?: string) => auth.adminUpdateUser(u.id, { password: nobodys(), user_metadata: cleared(u, CHOOSE + tag, displayName), app_metadata: { [HELD]: true } });
/* Supabase says "not confirmed" only after the password was right */
async function samePassword(auth: SupabaseAuth, s: SignUp) {
  try { await auth.logout((await auth.signInWithPassword(s.email, s.password)).access_token, 'local'); return true; }   // confirmed this very moment
  catch (e) { const a = e as AuthError; if (a.unavailable || a.status === 429) throw a; return a.code === 'email_not_confirmed'; }
}

/* the callback, right after the code was exchanged: must this player choose a password now? If so, any password from before stops
   working (and its sessions end) at once, not only when the new one is saved. Returns the user as it is afterwards */
export async function proven(auth: SupabaseAuth, kind: string, verifier: string, s: AuthSession): Promise<{ choose: boolean; user: AuthUser }> {
  if (!auth.hasServiceKey) return { choose: kind === 'recovery', user: s.user };
  const tag = tagOf(verifier), has = s.user.user_metadata?.[TAG];
  if (kind === 'signup') {
    if (has === tag) return { choose: false, user: s.user };
    if (has === CHOOSE + tag) return { choose: true, user: s.user };
  } else if (kind !== 'recovery') return { choose: false, user: s.user };
  if (!(Date.now() - Date.parse(s.user.email_confirmed_at || '') < JUST_CONFIRMED_MS)) return { choose: true, user: s.user };   // a reset link on an account confirmed long ago (asked for, or sent because the address was signed up again): its password stays until a new one is saved
  return { choose: true, user: await auth.updateUser(s.access_token, { password: nobodys(), data: cleared(s.user, CHOOSE + tag) }) };
}
