---
title: Shops, trade and the gold in them
voice: A factor of Vespar
status: [playable-offline, online-verified]
rows: [F1, F2, F3, F4, F5, F6, F7, F9, D10, B5]
sources: [docs/design/GOLD_SINKS.md, docs/design/WORK_ORDERS.md, docs/design/VENDORS.md, docs/design/TOWN_TRADE.md, docs/server/SHOP_PURSES.md, docs/design/CONTRACTS.md]
checked: v0.309
wiki: [economy, crafting, anniabreen]
description: How shops, purses, regional prices, player trade, vendors, work orders and repairs fit together in Anniabreen Online.
---

# Shops, trade and the gold in them

*From a Vespar factor to a partner in Abeerdoom.*

> Ore up from Mynoc on the next cart, if the cart arrives. Send me a note on the Exchange for the value and I will send you a
> note on the Counting House for the ore, and let the roads keep their bandits to themselves.

A factor's complaint is also a fair summary: goods move, coin moves, notes move instead of coin when roads are bad, and
every one of them has a cost. This page describes the pieces.

## The shop counter

Every town has shops, and every shop has a **stock** that moves. A shelf that is full sells a little cheaper. A shelf that is
nearly bare sells dearer, up to a ceiling. Shops buy back what you bring, at a lower price than they sell it.

A shop pays from a **purse**. A fresh shop counter holds 1,000 gold online, refills 150 gold an hour and fills a little further
when players buy from it. It pays only what it holds. So a shop cannot be emptied of coin and cannot mint any: the purse
is the only source of shop gold, and it refills at the same slow pace for everyone. If you bring more than the counter can
pay, it asks you to come back later. Those numbers are the owner's and may be tuned.

Gear is bought back at a modest premium for better material and quality, reduced by wear and capped at twice the plain price.

## Towns want different things

Every town has goods it has plenty of and goods it lacks. Mynoc has metal in plenty and lacks fish and magic goods. Moonglen
has magic and alchemy goods and lacks metal. A shop's panel tells you what its town has plenty of and what it wants. The price
gaps are small and **never allow a loop**: you cannot buy at one counter and sell at another for a profit. What they change is
*what you carry*, because a smith in Mynoc who takes ingots to a town that lacks metal is paid a little more than at home. How
profitable a long trade route should be is still under balance review.

## The bank

Every bank is one account: what you deposit in one town waits at all of them, and nothing in the bank is lost when you die. You
can take part of a stack out. A banker also writes **bank notes**, light slips worth a stated sum that can be traded, carried
or banked like any item. Like gold, a note in your pack lies on your body if you fall.

## Between players

- **Secure trade** (online): two players put goods, gold, pets and house deeds in a window and both must agree.
- **Vendors** (online): hire a vendor from Beam & Measure in Mynoc for 1,250 gold and place it inside your house. It sells your
  goods at the prices you set, keeps what it takes and draws a small daily wage from its own takings. If it cannot be paid, it
  quits but keeps your goods and gold until you dismiss it.
- **Contracts and bounties** (online): post a delivery, a hunt, or a bounty on a red murderer's head on a notice board. The
  clerk holds the reward and a fee that is not returned. Bounties are for reds only.
- **Herald adverts** (online): pay a town crier at the bank to call out a message.

## Work for crafters

Keepers who work a craft (smiths, armourers, tailors, tanners, carpenters and the workshop) hand out **work orders**: once an
hour you can take an order for pieces you can already make. Hand in what you made, at full condition, and you are paid from the
keeper's purse, up to 600 gold an order, plus one reward: materials, tools or something cosmetic. Never a fighting bonus,
never new gold from nowhere.

## What takes gold back out

Repairs, reagents, arrows, bandages, house deeds, house and vendor upkeep, stable fees, wages and ship deeds. They are the other
half of the loop. The aim is for those recurring costs to take back about a quarter to two-fifths of the gold that enters the
world, which keeps prices moving but not running away. A hunter's reagents and arrows are most of it. Paid repairs give a
warrior, who spends almost nothing else, a steady cost.

:::aside
**Status.** Shops, purses, banks, notes, regional prices, work orders and repairs are **Playable** in single-player and
**Online · verified**. Secure trade, hired vendors, herald adverts, contracts and bounties need other players, so they are
**Online · verified** only. Housing is both. No public online realm is open yet. Rows F1 to F7, F9, D10 and B5.
:::
