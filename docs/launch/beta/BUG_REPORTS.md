# Bug reports

## Discord (`#bug-reports`, one bug per post)

The server setup already puts a shorter template on this forum (`tools/discord/server.json`). For the beta, use this one.
Nothing on Discord has been changed. The `#playtests` and `#playtest-feedback` channels are still hidden.

```
What happened:
What you expected:
How to make it happen again:
Character name and where you were:
Time (with your time zone):
Device and browser (e.g. iPhone Safari, Windows Chrome):
Version (the browser tab title shows it, e.g. v0.331):
Screenshot or clip (optional):

Cheats, item copying, account problems: do NOT post here. Send a Developer a direct message.
Never post your e-mail or password.
```

## GitHub

Form: [`.github/ISSUE_TEMPLATE/playtest-bug.yml`](../../../.github/ISSUE_TEMPLATE/playtest-bug.yml). It appears once merged to
`main`. Issues are public and need a GitHub account, so most testers will use Discord or the in-game Help page.

## Reading the reports

Claude cannot read Discord or the in-game help queue from the project.

1. **During a session:** the owner (or a moderator) watches `#bug-reports` and the GM panel's help pages.
2. **After each session, or once a day:** the owner pastes or screenshots the new posts and pages into the project chat,
   without e-mail addresses.
3. **A thread sorts them:** removes duplicates, reproduces, and files one GitHub issue per bug (label `bug`, title starting
   `[beta]`, no names). The same pass reads the realm-alert and suspicion-alert issues.
4. **Priority:**

| Level | Meaning | Response |
| --- | --- | --- |
| P0 | exploit, lost or doubled property, account access, cannot sign in, realm down | at once; pause the session if needed. Exploits get **no public issue** |
| P1 | blocks a normal activity for many | fixed before the next session |
| P2 | everything else | batched |

5. **Closing the loop:** a short note in Discord of what was fixed and in which version, sent only with the owner's yes.
