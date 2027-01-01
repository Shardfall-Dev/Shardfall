# Disguise kits (SBX-6)

Row SBX-6 of `docs/design/SANDBOX_AUDIT_2.md`. The owner dropped the thieves' guild on 2026-12-13 (stealing from players is open
to everyone, `docs/STANDING_DECISIONS.md`), so the kit is an ordinary item anyone may buy and use. In the classic spirit, under our
own names. Offline and online, one set of rules: `src/disguise.js` (`SF.DISGUISE`, pure, also evaluated by the server through
`shared/game-rules-adapter.js`).

## The item

| What | Rule |
| --- | --- |
| Who sells it | Every tailor, 240 gold (`SF.PRICES.disguise_kit`). Anyone may buy it; no guild, no skill. |
| Uses | 5 (`SF.DISGUISE.USES`). Each use is one disguise; the last use spends the kit (journaled online as `item.disguise`, no gold). A keeper buys a kit back in proportion to the uses left. |
| How long | 30 minutes (`SF.DISGUISE.DUR`, 1800 s). Using the kit again while disguised gives a new face and a fresh 30 minutes. |
| What changes | A borrowed name (first and family name from the kit's 24 × 24 lists, never your own, never a name already walking the world online) and a changed face: another hair colour, another hair style for your body, a beard or none. Body, skin and clothes stay. The guild tag and the banner badge are hidden (as Veiled Identity already did). |
| Taking it off | Any time, free ("Take off"). |

The kit's names are kept: no new character may be created with one (`CR.checkName`), and a character who enters the world with a
name someone is wearing strips that disguise. So a borrowed name never copies a real one. A kit also never gives the same player one of the last twelve names it gave them (`K.LAST_WORN`).

## What a disguise never changes

A disguise changes your face, not what you have done.

- **Notoriety shows through.** A blue stays blue, a grey stays grey, a red stays red, with the same overhead colour. Guards act
  on notoriety exactly as before, so a disguise never gets a criminal or murderer past the watch.
- **Murder counts, criminal flags and bounties** stay on the character (they are keyed by character id). A victim reports the real
  killer from its ghost; a bounty on a red stays on that red; a hunter claims it by killing the character, whatever face it wears.
- **Kill credit, bodies, houses, vendors, contracts** stay the character's own. A body is the character's body.
- **Greenhand**: a Greenhand cannot put on a disguise (the green name stays honest).
- **Banner war**: the side's badge is hidden while disguised, but enemies of the war are still lawful targets (`SF_LAW.atWar`
  reads the character, not the face). A standard bearer cannot be disguised, and taking up a standard strips a disguise.

## When it is refused

A ghost; a Greenhand; a criminal (grey, or a red whose criminal flag is still running: you cannot change faces while the watch is
after you); a standard bearer; a character in Borrowed Form; a hidden character; anyone struck or striking in the last 10 seconds.

## When it ends

| Event | Line |
| --- | --- |
| Its 30 minutes are up | "Your disguise wears off." |
| You take it off | "You take off your disguise." |
| You attack a person: a character, a townsperson or a hired banner guard, by blow, arrow or harmful spell (also one a Mirror Ward turns back), you or your pet | "Your disguise slips as you strike." The victim is told your own name. |
| A guard's blow lands on you | "The watch tears off your disguise!" |
| You take up a standard | "You cannot bear a standard in disguise." |
| You cast Veiled Identity or Borrowed Form | "The spell takes the place of your disguise." |
| Death | it is gone with the other boons |

It is not saved online (a disguise ends when the character leaves the world). Offline the casting state is saved with the game
clock, so a disguise put on before saving is still on after loading until its time runs out (as Veiled Identity always was).

**Stealing keeps the disguise.** That is what a kit is for: a victim who notices you snooping or stealing is told the borrowed
name, and you turn grey as always (grey shows through, guards come). Looting a body is a crime the same way and keeps it too.

## Witnesses (offline)

Offline, townsfolk who see a crime remember the offender for 10 minutes and will not deal with them (`src/law.js` `lawRefuses`).
They now remember the face they saw (`lawFace`: your own, or the borrowed name): a different face is not known to them. So a thief
seen stealing can wait out the grey flag, put on a disguise (or take one off) and come back to the shop. A murderer is refused
anyway: the red shows through.

Online, townsfolk have no such memory; the counters refuse murderers by notoriety, which a disguise does not change.

## Veiled Identity

The spell and the kit share one state (`mg.disguise`; the kit's is marked `kit: 1` and carries the look). Everything that reads a
borrowed name reads both. The spell keeps its own rules: one of four names, 60 + Magery seconds, no change of face, and it does not
end on attack (it is short and costs a circle-5 cast). Casting either spell replaces a kit's face.

## Known leaks (accepted)

As with Veiled Identity: the online presence list, the party window, a pet's owner name, a creature body's owner and
a vendor's sale notice still name the real character (bandage and healing lines borrow the name since 2026-12-27). The client also receives the character id of everyone in
view (needed for trade and targeting). These are small and were accepted for the spell; a later pass may borrow the name there too.

## Online

- `item { op: 'disguise', item }` (the kit's id) and `item { op: 'undisguise' }` (`shared/protocol.js`).
- The wearer hears `combat { k: 'disguise', ph: 'on' | 'off' | 'attack' | 'guard' | 'standard' | 'spell', msg }`; its status carries
  `disguise { name, left, kit, look }`. Everyone in view sees `look { t, name, form, look }` and a puff; `actor.enter` carries the
  borrowed name and appearance (`World.playerPayload`, `guise.ts shownLook`).
- The name and face are drawn from `crypto.randomInt`, never the combat stream (so a player cannot learn or steer it).
- Code: `World.disguiseOp`, `World.kitSlip` in `server/src/world/world.ts`; tests `tests/server/unit/disguise.test.ts`. Offline:
  `src/disguise-ui.js`; browser smoke `tests/magery-smoke/disguise.js`.
- Security review (shardfall-security, 2026-12-14): no critical; the high (an offline refusal bug in the patch) and the mediums
  (kit names could match a real character, the name came from the combat stream, a flagged red could disguise, attacks on hired
  guards and turned spells left the disguise on) are fixed in the same PR; buy-back by uses and "refused while hidden" too.
