---
title: How fighting works
slug: law/combat
voice: Sergeant-at-arms Roderic Hale for the first lines, then plain guide text
status: [playable-offline, online-verified, in-testing]
rows: [C1, C2, C3, C4, C5, C6, C7, C8, B6, G2]
sources: [docs/design/WEAPON_SYSTEM_V1_1.md, docs/STANDING_DECISIONS.md, src/procs.js, src/magery.js, server/src/world/combat.ts, server/src/world/magic.ts]
checked: v0.309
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
Peace/War button does the same. The server refuses a swing from peace. *(row C1)*

## Weapons

There are **49 weapons**, and each one carries **one effect that happens automatically**: a bleed, a stagger, a stunning blow,
a second strike. You do not press anything for it. You choose the weapon that suits how you fight, and the effect comes with
the choice. Weapons have reach and a swing timer; archers spend arrows; wear takes a toll on blades and armour alike.
*(rows C2, C3)*

> **Box. Numbers.** Effect chances, damage and timings are in the player wiki and are still being tuned before launch, so this
> page gives none. *(row C3)*

## Armour

Armour comes in families with their own look, and you wear it piece by piece on the paper doll. Better materials and better
makers' marks cost more and last longer, and everything wears out. Creatures have no armour to wear, only their own hides.
*(row C4)*

## Magic

Anniabreen's spellbook has **64 spells in eight circles**. A spell needs mana and reagents. A spell you have prepared is **held ready for about thirty seconds**, and a swing of your weapon does not cancel it,
so a mage may cast, strike and cast again. Wards turn spells back, fields burn and bind, areas strike many, summons fight for
you. *(rows C6, C7, C8)*

> **Box. Binding.** A bound target cannot be bound again while it is already held, and the immunity that follows is the same
> for one caster or for four. A wound breaks the bind. *(row C8)*

## Binding wounds

Bandages, potions and food heal, and cures treat venom. A bandage takes a few heartbeats and a blow will spoil it. Hale will
tell you that a bandage is the cheapest healer there is. *(row C5)*

## Pets

Tamed creatures follow, stay and attack on command. Feed them, keep them loyal, and bond them so that they come back.
An unbonded pet that dies is gone. *(row B6)*

## What is playable

| | Single-player | Online | Rows |
| --- | --- | --- | --- |
| War mode, melee and archery | **Playable** | **Online · verified** | C1, C2 |
| 49 weapons with automatic effects | **Playable** | **Online · verified** (numbers may change) | C3 |
| Armour and paper doll | **Playable** | **Online · verified** | C4 |
| Healing | **Playable** | **Online · verified** | C5 |
| 64 spells, precasting, crowd control | **Playable** | **Online · verified** | C6, C7, C8 |
| Taming and pets | **Playable** | **Online · verified** | B6 |
| Controller and handheld | **In testing** (not yet tried on real Steam Deck hardware) | n/a | G2 |
