# Second wave: beta places through Discord

For the planned "free beta" video. **Prepared only: nothing on Discord has been changed, no form exists, nobody is invited.**
Joining Discord lets a person **ask** for a place. It does not promise one, and no text or video should say it does.

## How it works (one person can run it)

1. A visitor joins the server and reads the pinned post in `#playtests`.
2. They fill in one short form. The form's answer sheet is the waiting list, oldest first.
3. Once a week the owner takes the next group, creates their accounts, sends the invite and gives the `Closed beta` role.

A form rather than tickets or direct messages: no bot to set up, e-mail addresses never appear on Discord, and the list sorts
itself.

### The form (Google Forms, on the game's Gmail)

Title: **Anniabreen Online closed beta: ask for a place**

> Free closed test, for people 16 or older. Places open in small groups, so joining the list does not guarantee one. Test
> characters are wiped before launch.
> We use your e-mail only to sign you in and to tell you about the test. The list is deleted when the game launches. To be
> removed sooner, write to support@anniabreen.com.

| Question | Type | Required |
| --- | --- | --- |
| Your Discord username | short text | yes |
| Your e-mail (you will sign in with it) | e-mail | yes |
| I am 16 or older | one tick box | yes |
| What will you play on? | Windows, Mac, iPhone, Android, Steam Deck | yes |

Confirmation message: *"You're on the list. We invite in small groups and will message you on Discord when your place opens.
We will never ask for your password."*

The age tick is the person's own word; nothing here can check it. Remove anyone who says they are younger.

In the answer sheet add three columns: **status** (waiting, invited, signed in, removed), **wave**, **invited on**. Share the
sheet with nobody who does not need it.

## Waves

| Wave | Who | Size | Opens when |
| --- | --- | --- | --- |
| 1 | people the owner knows | 5 to 10 | the [start checklist](README.md#before-the-first-tester) is done |
| 2 | first on the list | 10 | wave 1 has played two evenings with no P0 open ([levels](BUG_REPORTS.md#reading-the-reports)) |
| 3 and on | next on the list | 10 a week | the last week had no P0 open and the evenings ran without bad lag |

**Stop at 50 invited accounts** (wave 1 included) until someone has looked at how the realm ran with them. With 50 accounts
there cannot be more than 50 players at once, inside the 20 to 50 the [release gates](../RELEASE_GATES.md) set for a closed
beta. Stop inviting at once on any lost or doubled property, or a way into someone's account.

For each person in a wave:

1. Check the username is in the server's member list.
2. Create the account ([README.md](README.md#how-a-tester-gets-in-no-code-needed), about a minute each).
3. Send the invite by Discord direct message (or e-mail if their messages are closed).
4. Give the `Closed beta` role and mark the sheet.

Nobody signed in after 7 days: ask once. After 14, delete the account and offer the place to the next person.

## What a new member sees while waiting

`#welcome`, `#rules`, `#faq`, `#announcements`, `#dev-log`, `#general`, `#new-players` and `#bug-reports` as today, plus
`#playtests` (read only) with this pinned:

> **Closed beta: ask for a place**
> Anniabreen Online is in closed testing. It's free, for players **16+**, on evenings we announce here.
> **Ask for a place:** <form link>
> Places open in small groups, oldest request first. Joining this server does not give access by itself.
> When your place opens, the owner sends you a direct message and you get the **Closed beta** role.
> We will never ask for your password or a sign-in code. Test characters are wiped before launch.

Weekly, in `#playtests`: *"Wave N invited. M people are waiting. Next group: <day>."*

The invite to each tester is the message in [README.md](README.md#how-a-tester-gets-in-no-code-needed).

## Discord changes, to make by hand once the owner says so

1. Server Settings → Roles → **Create Role** `Closed beta`, any colour, **no permissions**, below `Moderator`.
2. `#playtests`: remove the `@everyone` "View channel" deny; keep posting to staff only. Add it to Onboarding's default channels.
3. `#playtest-feedback`: allow **View** for `Closed beta`; remove the allow for `Playtester` (anyone can pick that one).
4. Post and pin the text above in `#playtests`.
5. Make the form, open it in a private window to test it, then put its link in the pinned post only.

`Playtester` stays as "tell me about tests" and opens nothing.

**Do not run the "Discord server setup" workflow's polish step before the repository matches.** `tools/discord/polish.json`
still lists both channels as closed and `server.json` gives the feedback channel to `Playtester`, so a run would undo steps 2
and 3. A small PR updates both files when the changes are made.

## Before the video can go out

- [ ] Wave 1 has played at least two evenings and no P0 is open.
- [ ] The test realm runs the current build, sign-ups are closed, and the GM account works.
- [ ] The `Closed beta` role, `#playtests` post and form are live, and one outsider-style run worked: join, ask, invite, sign in.
- [ ] A privacy notice and the community rules are published (drafts: PR #820). Strangers are giving us e-mail addresses.
- [ ] support@anniabreen.com receives a test mail and someone reads it.
- [ ] "Link in bio" leads to a page where the Discord button is easy to find on a phone.
- [ ] The video says places are limited and 16+, promises no date and no instant access, and the owner has approved it and its
      caption.
- [ ] The website does not contradict it: the FAQ (checked at v0.309) still says no price has been announced.
