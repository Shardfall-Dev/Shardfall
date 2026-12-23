# The server is down: what to do

One page for Asmax, from a phone. The longer, technical steps are in [RUNBOOKS.md](../server/RUNBOOKS.md).

**First: do not panic and do not rush.** A stop or a crash does not lose gold, items, pets or houses that the game said were
saved. The worst crash costs a player about the last half minute of skill gains and walking. Players' pages reconnect by themselves.

## 1. Wait two minutes

A restart takes about 5 to 20 seconds, a deploy the same. The server restarts itself after a crash or a freeze.

## 2. Look at three pages

| Open | If you see | Go to |
| --- | --- | --- |
| `/api/health` on the game's address | it answers `ok` | the server runs; the problem is the player's network, or sign-in |
| [status.supabase.com](https://status.supabase.com) and your Supabase project | red, paused, or "read-only" | **A** |
| [status.flyio.net](https://status.flyio.net) and the app in the [Fly dashboard](https://fly.io/dashboard) | an incident | **B** |
| the same Fly page | the machine is `stopped` | **C** |
| the same Fly page | the machine runs, but health is red | **D** |

## 3. Do one thing

**A. The database is away.** Leave the game server alone. Players can go on playing, the game tells them it cannot save, and
saving starts again by itself within seconds of the database coming back. Do **not** restart the server while the database is
away: what was not saved yet would be lost.
- *Read-only* means the disk is nearly full. Supabase → Database → Settings: make the disk bigger. It can be changed only once
  every few hours, so go up by plenty.
- *Paused*: press Restore in the project.
- Away for more than 30 minutes: tell the players, and write to Claude.

**B. Fly has an incident.** Nothing to press. Tell the players and wait.

**C. The machine is stopped.** Fly → the app → Machines → the machine → **Start**. Wait one minute and look at health again.
If it stops again, go to D.

**D. It runs but is not well, or keeps stopping.** Restart it **once** (same page, **Restart**). If it is still down after two
minutes, write to Claude: "The realm is down, I restarted it once", with a screenshot of Fly's **Logs**. If it broke right
after an update, say so: going back to the version before is usually the fix.

## Never

- Never delete the Fly app, the machine or anything in Supabase.
- Never restore a backup on your own. It takes everyone back to that backup; we do it together.
- Never start a second machine. Only one may run the realm.
- Never put a password or key in a chat or a screenshot.

## What to tell players (Discord)

> The realm is down right now. We know and are working on it. Your characters and belongings are safe. The game page
> reconnects by itself, so you can leave it open. Next update in 30 minutes.

> The realm is back. If your page did not reconnect, reload it. If something is missing, open a help call with your character's
> name and the time.

## Afterwards

Ask Claude to check the realm's books (gold and items must add up) and to write down what happened.
