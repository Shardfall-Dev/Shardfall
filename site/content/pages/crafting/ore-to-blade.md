---
title: From ore to blade
voice: A journeyman of Redbell Forge, Mynoc
status: [playable-offline, online-verified]
rows: [B3, B4, B5, F1, F5]
sources: [src/rules.js, docs/design/DUNGEONS.md, docs/design/GOLD_SINKS.md, docs/design/WORK_ORDERS.md, docs/design/TOWN_TRADE.md]
checked: v0.309
wiki: [crafting, armor, skills]
og_image: media/diagrams/ore-to-blade.svg
description: One lump of ore, from the mountain face to the smith, the shop and the adventurer, and why the loop never dries up.
---

# From ore to blade

*As told at Redbell Forge in Mynoc, where the shift changes at two.*

> Because the mountain is not stupid, lad. Iron it lets you have at the top. Gold it makes you walk for. The good stuff, the
> stuff that turns a blade blue in the light, that is down where nothing is lit and something is breathing, and it's the
> carrying home that kills you, not the digging.

That is the whole trade in a few lines. What follows is the plain version, step by step. Every step is a real thing you can do
in Anniabreen today.

:::figure
![A row of six steps: a mountain vein, ore, an ingot, a blade, a trader and an adventurer, joined by arrows.](../media/diagrams/ore-to-blade.svg)
The loop in six steps. Icons and sprites are the game's own; the ore and ingot icons show mithril, the rarest metal. Plain iron
is where everyone starts. Figure built from `assets/backpack-icons` and the player-sprite sheets; no screenshot, no staged scene.
:::

## 1. The vein

You need a pickaxe and a rock face. Mining takes a little time and wears the tool: a pickaxe has a fixed number of uses set by its metal and quality, and a smith or tinker can make you a new one. Each face has a specialty, but the metal it
gives you depends on your **Mining skill**: below the face's gate you get plain iron, above it about half your swings may turn
up the better metal. Dungeons have veins too, and the deeper a dungeon level lies, the better the ore. Mynoc Mine is the place to
learn. Hollowdeep is the mining dungeon. A level's ore is better than the one above it, and the monsters are worse; that
bargain is the point.

## 2. The ore

Ore is heavy. A full pack of it slows you, and a slow miner on a road is a gift to a footpad. Bring a pack animal, a friend or a
short trip. Skill rises as you work: plain iron teaches you up to the top of the scale; the coloured metals teach in a window
around their own gate, so a miner who wants to reach the top has to go where the hard ore is.

## 3. The ingot

At a forge you smelt ore into ingots. Three iron ore make one iron bar, and it is an ordinary Blacksmithy action. Coloured
metals are smelted with **Mining** skill: the smelting recipe for each of the rarer metals has its own Mining minimum, and the
rarest has the highest. You can make your own forge as a piece of house furniture (see [the trades](professions.html)).

## 4. The blade

At an anvil, with tongs, you turn ingots and a few fittings into a weapon or a piece of armour. A longsword takes a handful of
ingots and a strap; a plate chest takes a great many more. Better metal means more durable kit that may weigh more or less than
iron (the mithril blade is the light one), and the better metals gate **Blacksmithy** as well as Mining. Your hand matters: the
chance to make something *exceptional* goes up with skill, and exceptional pieces carry the maker's mark and last longer. Plate, chainmail tunics and the great weapons are made only by players; no shop sells them.

Forty-nine weapons are in the game, and each of them has one effect that triggers on its own: a bleed, a stagger, a strike that
bites through armour. You do not press anything to use it; that is part of how combat works in Anniabreen (see
[the guide's skills page](../guide/classless.html)). So a smith is not choosing statistics. A smith is choosing a character for
the blade.

## 5. The trader

A shop will buy your blade, plain or finer. Gear is bought back at a rate that rises modestly with the material and the
quality, falls with wear and is capped at twice the plain price. The shop pays from a **purse**: a limited store of gold that
refills slowly. Sell too much to one shop in a short time and it tells you to come back later. Every town also has goods it has
plenty of and goods it lacks, so the same ingot is worth a little more in one town than another. The wiser smith sells where
the metal is dear.

If you do not want to sell to a shop, sell to a person. Players can trade securely with each other, post contracts at a
notice board, hire a vendor to stand in a house, and take **work orders** from a crafting keeper once an hour (see
[shops, trade and the gold in them](economy.html)).

## 6. The adventurer, and round again

A blade that is carried into a dungeon wears. Armour takes damage in the region it is struck. A smith, a tailor or a bowyer who
keeps a shop will **mend** a worn piece for gold: the price follows the damage, and a piece that has been mended too many times
has to be replaced. So wear ends in a new purchase, slowly, and the loop closes: a hunter is the smith's customer and the smith
is the hunter's armourer.

:::aside
**Why it never runs dry.** Hunters and delvers bring new gold in from monsters and chests. Reagents, arrows, bandages, repairs,
house deeds, wages and stable fees take gold back out. Those recurring costs are kept at about a quarter to two-fifths of
the gold entering the world, so prices can rise slowly without running away. Numbers are owner-set and may be tuned before
launch.
:::

## What is playable

| Part of the loop | Single-player | Online |
| --- | --- | --- |
| Mining, smelting, crafting, quality and the maker's mark | Playable | Online · verified |
| Paid repairs at crafting keepers | Playable | Online · verified |
| Shops with a living market, purses and regional price gaps | Playable | Online · verified |
| Work orders from crafting keepers | Playable | Online · verified |

*Online · verified* means the server code and its tests are in the game. Online play is open now as a free beta. Checked against v0.309.
