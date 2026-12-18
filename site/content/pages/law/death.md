---
title: Death, loot and getting back up
description: What happens when you die in Anniabreen Online: full loot, ghosts, getting back up and how to recover your belongings.
slug: law/death
voice: Sergeant-at-arms Roderic Hale, then plain rules boxes
status: [playable-offline, online-verified]
rows: [C9, D3, D5, A4, F2, E10]
sources: [docs/design/PVP_LAW.md, docs/design/GREENHAND.md, docs/server/LOGOUT.md, src/recovery.js, server/src/world/combat.ts, server/src/world/logout.ts]
checked: v0.309
wiki: [death, looting, greenhand, logging-out]
og_image: shots/death-ghost-corpse
---

# Death, loot and getting back up

*The sergeant, at the end of the lecture. Everyone is quiet for this part.*

{.dropcap}
You will die. Everyone who walks the road does, and the road is not unkind about it, only plain. Here is how it goes.

## What happens when you die

You become a ghost. Your body falls where you stood and **keeps everything you were carrying and wearing**. A ghost cannot
touch the world. It can walk to a healer or a shrine, and a healer will raise it back to life. You return with your skills,
your name and nothing else you had not put away.

## Full loot

Anniabreen is a full-loot world. A body may be opened and emptied by anyone: friend, stranger, a passing red, the person who
killed you. The one rule that touches loot is the one that protects the blue: **taking from an innocent's body in the first
ninety seconds after it falls is a crime**, unless the body is yours. After ninety seconds the body is open to all.

So the habit of the careful is easy to say and hard to keep:

1. Put what you cannot lose in the bank.
2. Carry on the road only what you are ready to watch someone else carry away.
3. Go with company, or go quietly.

## Coming back

Healers keep the houses of the realm: the White Hand, the Mercy House, the Quiet Ward and the rest. They raise anyone who
asks, and they ask nothing of the dead. Every town keeps a shrine, and travellers bind there before a long journey. Walk, as a ghost, to a healer or a shrine; then run to your body, take back what is still there, and be careful on the way.

> **Box. A murderer's price.** If you die with five or more short murder counts, a healer takes ten to twenty per cent of your
> skills and stats as the price of restoring you. See [Blue, grey and red](notoriety.html).

## The Greenhand exception

For a new character's first five hours of play, death takes nothing. The body is not left behind. The ghost is carried to the
nearest healer or shrine and can be restored at once, with every belonging still in the pack. It is the only exception to full
loot in Anniabreen. It ends after five hours of play, counted only while you play, or sooner if you say *"I WANT TO REVOKE MY
GREENHAND STATUS"* twice within thirty seconds.

## Leaving the world

Closing the game is not the same as being safe. A character whose player leaves or whose connection fails **stays in the
world for five minutes**, where it can be attacked, unless:

- it is inside an inn and has been out of combat for two minutes; or
- it is at its own secure camp with a bedroll (a campfire tended for about thirty seconds first); or
- it is a Greenhand, who leaves at once from anywhere.

While your character lingers, no other character of your account may enter the world. A lost connection keeps a short grace
(ten seconds) so that a phone that drops for a moment comes back to the same body.

> **Box. Online only.** The five-minute rule exists because other players exist. In the single-player game, closing the page
> simply saves.

## What is playable

| | Single-player | Online |
| --- | --- | --- |
| Death, ghost, corpse, healers, shrines | **Playable** | **Online · verified** |
| Full loot and the 90-second rule | **Playable** | **Online · verified** |
| Greenhand | **Playable** | **Online · verified** |
| Leaving the world: 5 minutes, inns, camps | n/a | **Online · verified** |
| The bank | **Playable** | **Online · verified** |
