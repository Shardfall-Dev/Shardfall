---
title: The Banner War
voice: A herald of each side
status: [online-verified]
rows: [D6, D7, D1, D3, A4, D8]
sources: [docs/design/BANNER_WAR.md, shared/banner.js, server/src/world/banner.ts, src/banner.js, docs/website/FEATURE_STATUS.md]
checked: v0.309
wiki: [banner-war, law]
description: The Crown's Oath and the Scarlet Pact, their strongholds, ranks, standards, offices and gear, and the rules that keep the war fair.
---

# The Banner War

Two sides are sworn in Anniabreen, and neither is the good one. The war between them is fought by volunteers; the bill is paid
by the four towns that change hands.

| | **The Crown's Oath** | **The Scarlet Pact** |
| --- | --- | --- |
| Patron | Lord Scottish, King of Anniabreen | Vharra the Red |
| Colours | royal blue and gold | scarlet and black |
| Tag over the head | Oath | Pact |
| Stronghold | **Oathwatch**, a royal hill fort in the wilds | **Scarlet Spire**, a ruined tower fort in the wilds |
| Who may swear | Anyone who is not a murderer. A red may come in only with a whole guild | Anyone, murderers included |

## Two voices

*Read by the heralds of the Crown's Oath at Oathwatch.*

> Whoever would walk the King's road in safety, let them keep it. The watch holds the towns; the Oath holds what lies between.
> We swear on no blood but our own, to no master but the crown, and we ask of you only what the crown has always asked: keep
> your word, pay your due, and leave the road better than you found it.

*Nailed to the banner pedestal in Mynoc's square, the morning after the standard was taken.*

> MYNOC. You paid the Winter Levy in ore you dug with your own hands. You paid it to a crown that bought the bread with your iron
> and called it charity. Your charter still hangs in Charter Hall. Read it. The Scarlet Pact asks no levy, keeps no ledger, and
> needs no king. Come to the Spire. Bring your hands. We will give you back your name.

Each side tells the story its own way. The Pact is a political cause with a grievance; it takes murderers, which is a rule of
the game and not a verdict on its members. Being sworn to the Pact does **not** make anyone a murderer:
only the law of the realm does that. The Oath keeps order and asks for obedience. Choose by what you want to fight for.

## How the war works

**Swearing.** At the banner stone inside a side's stronghold you may *Swear*. One character per account may be sworn. A
Greenhand cannot swear. If you are in a guild, only the guildmaster can swear, and swears the whole guild. Once the two sides
together hold thirty sworn characters, the stone refuses anyone who would make the larger side much larger than the smaller, and
tells you which side is open.

**Leaving.** You may resign at any stone of your side, but you stay sworn, and attackable, for seven days. You cannot swear again
for seven days after that. A sworn character cannot be deleted. You cannot dodge a war by going away and coming back.

**Who may fight whom.** A character sworn to the Oath and one sworn to the Pact are *enemies*. Attacking an enemy is no crime,
killing one is no murder, looting their body is no crime, and the town guards stay out of it. Their names are drawn orange.
Everyone else is protected exactly as before: hurting a blue stranger, a Greenhand or someone on your own side is a crime.

**Kill points and rank.** Killing an enemy takes a tenth of their kill points and earns **war marks**. Points set your rank, one
to ten, and your title. Points fade slowly if you stop fighting, so a rank is kept by fighting. There are rules against farming
points from friends or from the same player again and again.

| Rank | Oath | Pact |
| --- | --- | --- |
| 1 | Oathsworn | Bloodsworn |
| 2 | Shieldbearer | Cutthroat |
| 3 | Man-at-Arms | Reaver |
| 4 | Sergeant | Blade of the Pact |
| 5 | Banneret | Scarlet Hand |
| 6 | Knight of the Oath | Bloodcaller |
| 7 | Knight-Captain | Pactmaster |
| 8 | Marshal | Crimson Lord |
| 9 | Lord Marshal | Scarlet Hierarch |
| 10 | Champion of the Crown | Vharra's Chosen |

**The price of falling.** A sworn character killed by an enemy is *war-weary*: a third of every skill is lost for twenty minutes
of real time, and logging out does not clear it. Dying to creatures or to anyone who is not an enemy does not do this.

## Standards and towns

Four towns each keep a **standard** on a stone pedestal in the square: Mynoc, Vespar, Brackenwold and Moonglen. Abeerdoom has
none. It is the King's seat and every new character's first home, and nobody holds it.

1. A sworn character with enough **Stealing** may steal a standard from its pedestal. A failed attempt reveals the thief.
2. The bearer shows the banner over their shoulder, cannot hide, ride, recall, gate or sail, and has one hour to bring it to their
   own side's plinth in the stronghold. Everyone in view is told. A bearer who dies drops it where they fall.
3. At the plinth it turns for a day of real time.
4. Then it must be carried home to its own town's pedestal within the hour. Do that, and your side **holds** the town for at least
   three days.

Every step is announced to the realm in the journal, never a chat window.

## Offices

- **The commander** is elected each week by the side. They set the tithe on marks, speak to the whole side once an hour, and
  name a sheriff and a steward for each held town.
- **The sheriff** hires the side's guards for a town from the treasury. They stand near the standard and fight only the side's
  enemies. They can be slain, by enemies, and a slain guard is a guard the treasury must hire again.
- **The steward** sets a tax on what the town's shops sell, from a discount to a surcharge, and may change it twice a day at most.
  A tax goes to the side's treasury.

A town's shops, banker and healer still serve everyone, whoever holds it, and the town watch still keeps the peace between
everyone who is not at war.

## Gear and traps

At a quartermaster, marks buy an **oath** on a piece of kit. A sworn piece takes the side's colours, cannot be stolen, stays
with you at death for twenty-one days and can only be worn by the side. How many sworn pieces you may wear grows with your rank.
This is the one deliberate hole in full loot, and it is small by design. Sworn **tinkers** can set **traps** near a held standard
or in the stronghold: they hurt only the side's enemies, who may see them with Detecting Hidden and disarm them with Remove Trap.
Each side's healer at its stone restores its ghosts. The Pact's healer will restore a murderer; the Oath's will not.

## What is not in the game

**War horses** are not built. The war is online only and has no single-player form.

:::aside
**Status.** The banner war and its traps are **Online · verified**: the server code and its tests are in the game (rows D6 and
D7). No public online realm is open yet, so no side holds a town today.
:::
