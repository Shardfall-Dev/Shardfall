---
title: How fighting works
description: How fighting works in Anniabreen Online: war mode, weapons, armour and magic, and the rules that decide who wins a fight.
slug: law/combat
voice: Sergeant-at-arms Roderic Hale for the first lines, then plain guide text
status: [playable-offline, online-verified, in-testing]
rows: [C1, C2, C3, C4, C5, C6, C7, C8, B6, G2]
sources: [docs/design/WEAPON_SYSTEM_V1_1.md, docs/STANDING_DECISIONS.md, src/procs.js, src/magery.js, server/src/world/combat.ts, server/src/world/magic.ts]
checked: v0.320
wiki: [combat, weapons, magery, armour]
og_image: shots/combat-war-mode
---

# How fighting works

*Sergeant Hale, on the yard by the barracks: "Draw, set your feet, and mind what you are swinging at."*

{.dropcap}
Fighting in Anniabreen is plain by design. You choose your weapon, your armour and your target. There are no pressed abilities,
no hotbars of cooldowns, no talent trees. What your weapon does besides cut, it does by itself.

## War mode

Peace is the default and is never saved. You attack only from **war mode**, with your weapon raised. On a computer, Tab
switches between peace and war, Q cycles your targets, and clicking a selected creature again attacks it; on a phone a
Peace/War button does the same. The server refuses a swing from peace.

## Weapons

There are **49 weapons**, and each one carries **one effect that happens automatically**: a bleed, a stagger, a stunning blow,
a second strike. You do not press anything for it. You choose the weapon that suits how you fight, and the effect comes with
the choice. Weapons have reach and a swing timer; archers spend arrows; wear takes a toll on blades and armour alike.

> **Box. Balance.** Every weapon is the best pick in at least one situation and none is the best everywhere. Armour always lets part
> of a blow through, so daggers, knives and the fast swords stay useful against plate while maces and hammers still break it.
> Exceptional quality, metals and woods add a modest percentage, not a doubling, because full loot means a lost sword must never
> cost you half your strength. Every number is in the player wiki.

## Armour

Armour comes in families with their own look, and you wear it piece by piece on the paper doll. Better materials and better
makers' marks cost more and last longer, and everything wears out. Creatures have no armour to wear, only their own hides.

## Magic

Anniabreen's spellbook has **64 spells in eight circles**. A spell needs mana and reagents. A spell you have prepared is **held ready for about thirty seconds**, and a swing of your weapon does not cancel it,
so a mage may cast, strike and cast again. Wards turn spells back, fields burn and bind, areas strike many, summons fight for
you.

> **Box. Binding.** A bound target cannot be bound again while it is already held, and the immunity that follows is the same
> for one caster or for four. A wound breaks the bind.

## Binding wounds

Bandages, potions and food heal, and cures treat venom. A bandage takes a few heartbeats and a blow will spoil it. Hale will
tell you that a bandage is the cheapest healer there is.

## Fighting other players

Players fight players only from war mode, and only where the law allows it. A blow on another player is halved after armour.
A **Greenhand**, a new player in their first five hours, can neither harm nor be harmed by other players, keeps their belongings
at death and cannot steal; after that the full-loot rules apply to everyone. The law page has the rest: grey and red names,
murder counts, guards and what the dead lose ([the law](index.html)).

## Pets

Tamed creatures follow, stay and attack on command. Feed them, keep them loyal, and bond them so that they come back.
An unbonded pet that dies is gone.

## What is playable

| | Single-player | Online |
| --- | --- | --- |
| War mode, melee and archery | **Playable** | **Online · verified** |
| 49 weapons with automatic effects | **Playable** | **Online · verified** |
| Armour and paper doll | **Playable** | **Online · verified** |
| Healing | **Playable** | **Online · verified** |
| 64 spells, precasting, crowd control | **Playable** | **Online · verified** |
| Taming and pets | **Playable** | **Online · verified** |
| Controller and handheld | **In testing** (not yet tried on real Steam Deck hardware) | n/a |
