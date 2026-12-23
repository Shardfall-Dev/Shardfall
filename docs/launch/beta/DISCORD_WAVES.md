# The beta code: Discord, limit steps, leaks and the two checklists

**Draft. Nothing on Discord has been changed, no post is up and nobody is invited.** The code itself is still being built.
Never write the real code in this repository.

One shared code replaces hand-made accounts, the Google Form and the `Closed beta` role: testers make their own account, so
nobody collects e-mail addresses or hands out places one by one. What limits the beta is the **account limit** on the code.

## Where the code is given out

| Stage | Where | Who sees it |
| --- | --- | --- |
| Tonight | a private message from the owner to each person | people the owner knows |
| After the video | pinned post in `#playtests` | anyone who joins and accepts the server rules |
| Never | the video, its caption, the website, `#general`, GitHub | |

A code pinned on a public server is not a secret. That is accepted: the account limit protects the server, not the code.

## Raising the limit

| Step | Limit (accounts) | When |
| --- | --- | --- |
| Tonight | 10 | |
| Video goes out | 20 | the checklist below is done; **use a new code**, not tonight's |
| Then | 30, 40, 50 | one step at a time, each after a week (or two evenings) with no P0 open and no bad lag |

**Stop at 50** until someone has looked at how the server ran. 50 accounts cannot put more than 50 players on at once, inside
the 20 to 50 the [release gates](../RELEASE_GATES.md) set. At the limit, say so in `#playtests`: *"This round is full. More
places soon."* (P0 and the other levels: [BUG_REPORTS.md](BUG_REPORTS.md#reading-the-reports).)

## When the code leaks

Expect it. Signs: the account count rises when nobody was invited, or strangers appear who are not on Discord.

1. **Change the code.** Accounts already made should keep working (to be confirmed against the finished change).
2. If the count is still climbing or something is wrong, set the limit to the number of accounts that exist.
3. Remove troublemakers: ban in the GM panel ([SANCTIONS.md](../../server/SANCTIONS.md)), or delete the user in Supabase.
4. Give the new code to the people who still need it, privately first.

A leak alone is not an emergency. Lost or doubled property, or a way into someone's account, is: stop sign-ups and pause the
session.

## Tonight: the first small group

- [ ] The too-short origin secret is replaced with a 40-character one, so the test server can be deployed again.
- [ ] The code change is merged and deployed, on the current build. **If it is not ready, use the
      [fallback](README.md#fallback-hand-made-accounts-no-code-needed).**
- [ ] No load or speed test is running on the server during the session.
- [ ] The owner has made a new account with the code from a second address: mail arrives, sign-in works, a character can play.
- [ ] A wrong code is refused.
- [ ] Bigger machine switched on, after the deploy.
- [ ] Testers have been told: 16+, wiped before launch, where to report bugs.

For friends, a Game Master login and published rules can wait: a user can be removed in Supabase.

## Before the public video

- [ ] Friends have played at least two evenings and no P0 is open.
- [ ] The account limit was seen to refuse the account over it.
- [ ] A Game Master login with its authenticator code works, and a ban has been tried.
- [ ] A privacy notice and the community rules are published (drafts: PR #820). Strangers are giving the server e-mail addresses.
- [ ] support@anniabreen.com receives a test mail and someone reads it.
- [ ] A new code, limit 20, and the pinned post and `#playtests` are live.
- [ ] "Link in bio" leads to a page where the Discord button is easy to find on a phone.
- [ ] The video says free beta, limited places and 16+, promises no date, and the owner has approved it and its caption.
- [ ] The website does not contradict it: the FAQ (checked at v0.309) still says no price has been announced.

Off-site backups are not on either list: beta characters are wiped anyway.

## Posts (drafts)

**Tonight**, in `#announcements` or `#general` (no code in it):

> 🕯️ **The first lantern is lit.** Tonight a small group steps into the Anniabreen Online closed test.
> This first night is by invitation. More places will follow.
> Testers: 16+, characters are wiped before launch. Found a bug? Post it in #bug-reports.

**After the video**, pinned in `#playtests`:

> **Free closed beta** (16+)
> Open https://test.anniabreen.com, press **Play Online** → **Create an account**, and use the code **<code>**.
> Places are limited. If the code says the round is full, watch this channel.
> We will never ask for your password. Test characters are wiped before launch. Please keep the code in this server.

## Discord changes, by hand, once the owner says so (not needed tonight)

1. `#playtests`: remove the `@everyone` "View channel" deny, posting stays with staff. Add it to Onboarding's default channels.
2. Post and pin the text above.
3. Before running the "Discord server setup" workflow's polish step, take `playtests` out of `closed.channels` in
   `tools/discord/polish.json`, or the run hides it again.
