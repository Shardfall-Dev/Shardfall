---
title: The Law of Anniabreen
description: The Law of Anniabreen: how blue, grey and red names, town guards, death and full loot work in Anniabreen Online, told by a watch sergeant.
slug: law
voice: Sergeant-at-arms Roderic Hale, Abeerdoom watch, then plain rules boxes
status: [playable-offline, online-verified]
rows: [D1, D2, D3, D4, D5, A4, C9]
sources: [docs/design/PVP_LAW.md, docs/design/GREENHAND.md, docs/server/LOGOUT.md, shared/law.js, shared/greenhand.js, server/src/world/law.ts, server/src/world/watch.ts]
checked: v0.309
wiki: [law, death, looting, greenhand]
og_image: shots/law-guard-and-red
---

# The Law of Anniabreen

*Spoken by Sergeant-at-arms Roderic Hale of the Abeerdoom watch, to every recruit, and written up by the clerks as a notice
for the gate.*

> HEAR THE LAW. A name in blue is an honest person. Strike one unprovoked and you are a criminal for a time, and the watch
> will cut you down inside these walls. Kill one, and the dead will name you to us. Five names and you are counted a
> murderer in every town of the realm.
>
> Beyond these gates the watch does not walk. The law still does. It is only slower.

Anniabreen is a **full-loot, open-PvP** world. That is not lawlessness. It is a world with one short law and a great many
people who have decided what it is worth to them. This section explains the law in four pages.

| Page | What it answers |
| --- | --- |
| [Blue, grey and red](notoriety.html) | Who may hit whom, what makes you a criminal, what makes you a murderer, what the guards do. |
| [Death, loot and getting back up](death.html) | What happens to your gear when you die, who may take it, how you come back, and what the Greenhand exception covers. |
| [Risk and reward on the road](roads.html) | Three people tell you what the road costs: a merchant, a miner and an outlaw. |
| [How fighting works](combat.html) | War mode, weapons and their automatic effects, spells held ready, bandages. |

## The law in one sentence per colour

- **Blue.** An honest person. You may not strike a blue without a reason the law accepts.
- **Grey.** A criminal for a short time. Anyone may fight a grey, and guards inside a town will.
- **Red.** A murderer. Anyone may fight a red and loot a red; guards inside a town attack a red on sight, and shopkeepers
  and trainers will not deal with one.
- **Green.** A Greenhand, a newcomer in their first five hours of play (online, of the account). No player may harm or rob
  a Greenhand, and a Greenhand may harm or rob no player.

## The rules at a glance

*Plain facts, out of the world: the numbers are the ones the game uses today.*

| Rule | Value |
| --- | --- |
| Criminal flag | 2 minutes, renewed by every further crime |
| Fighting back | Whoever attacks you (or your pet) gives you the right to fight them for 2 minutes |
| A murder | Killing an innocent you had no right over |
| Murder counts | Each count fades in 8 hours of play (short-term) and 40 hours of play (long-term); time counts only while the character is in the world |
| Red name | 5 or more long-term counts |
| Penalty | Dying with 5 or more short-term counts costs 10 per cent of skills and stats when restored to life, 2.5 per cent more for each count above five, at most 20 per cent |
| Loot rights | Taking from an innocent's body in its first 90 seconds, when it is not your own, is a crime; after that the body is open to all |
| Guards | Fight greys and reds inside a town; cannot themselves be fought online |
| Leaving the world | A character stays 5 minutes, attackable, unless it is in an inn out of combat for 2 minutes or at its own camp with a bedroll |

## What is playable

| Part of the law | Single-player | Online |
| --- | --- | --- |
| Notoriety and murder counts | **Playable** (applies to townsfolk, adventurers and outlaws) | **Online · verified** |
| Guards | **Playable** | **Online · verified** |
| Full loot of bodies | **Playable** | **Online · verified** |
| Player-versus-player fights | not applicable (nobody else to fight) | **Online · verified** |
| Leaving the world, the 5-minute rule | not applicable | **Online · verified** |
| Greenhand | **Playable** | **Online · verified** |

The online parts are in the game and tested on the server. They are live now in the free open beta; the full launch is coming soon™.
