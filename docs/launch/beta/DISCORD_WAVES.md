# The beta code: where it is posted, limits, leaks and what is still missing

**State 2026-12-23, afternoon.** The video is out on TikTok and Instagram ("Free beta. Invites go out on Discord first. Join the
Discord"), so strangers may join the server today. The sign-up code is merged (#851). The realm opens only after the launch
thread says it is ready and the owner says yes. **The code itself is never written in this repository.** The ready-to-paste
posts, which contain it, are in the project files (`launch/BETA_DISCORD_POSTS_2026-12-23.md`).

## Settings

One code, half public by the owner's choice. **50 accounts**, at most **30 playing at once** (then the waiting line). Both are
set on the test server by us after the final deploy; the owner clicks nothing. If `BETA_CODE` or `BETA_MAX_ACCOUNTS` is later
set in GitHub, it overrides those values (`docs/server/BETA_CODE.md`).

Three posts, all in `#announcements`, which every newcomer can already see, so no Discord permission changes are needed: a
welcome now, the opening with the code, and "this round is full".

One internet address can make 5 accounts a day and gets 10 wrong codes in 15 minutes.

## When the code leaks or something goes wrong

A code on a public server is expected to travel; the 50-account limit is the protection. To stop new accounts, set the limit to
0; to replace the code, set a new one and lower the limit to the places still free (**a new code counts from nought**). Both
restart the server. Existing accounts keep working. Remove a troublemaker with a GM ban
([SANCTIONS.md](../../server/SANCTIONS.md)), or in Supabase if no GM login is set up; a deleted account keeps its place.
Lost or doubled property, or a way into someone's account: pause the session.

Raise above 50 only after evenings with no P0 open ([levels](BUG_REPORTS.md#reading-the-reports)) and no bad lag.

## What is still missing now that the video is out

| Item | State | Smallest fix today |
| --- | --- | --- |
| Rules | Discord has 8 rules that new members accept. The fuller game rules (#820) are not published | One line in the opening post: the Discord rules apply in the game too |
| Privacy notice | **Missing.** Nothing published (`privacy.html` is not on the site) | The policies work (#820) is preparing one short page; needs the owner's yes and the name of who is responsible |
| support@anniabreen.com | Set up; no test mail confirmed | The owner sends one from another address and sees it arrive |
| FAQ on the website | Says there is nowhere to join and no price announced | Ready in #871 (held): merge when the owner opens the beta |
| GM login | Optional tonight | Without it, remove people in Supabase |

The earlier condition of two clean evenings before the video no longer applies.
