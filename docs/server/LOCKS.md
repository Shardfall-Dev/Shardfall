# Locks and keys (UOR-1e)

One lock model for every lockable thing: `shared/locks.js` (`SF_LOCKS`), pure and shared by the game and the server. Today it
locks the tinker's lockbox; housing (`docs/design/HOUSING.md` §5.2: house doors, secure containers, rekeying) and later ship
keys are meant to use the same fields and functions, so nothing in it knows what carries the lock.

## The model

A lock is fields on the thing that carries it: `locked`, `lockLvl` (1–100, the pick window is `SK.lockWindow(lockLvl)`, from
lockLvl − 10 to lockLvl + 40), `keyId` (which key fits), `nopick` (a lock no pick can open: house doors) and `picked`
(`{ by, at }`, read by Forensic Evaluation).

A key is an ordinary item, id `key`, that never stacks: `{ keyId, lbl }`, shown as "Lockbox key". It can be traded, stolen,
looted and dropped like anything else; a stolen key opens the lock (old-school, as HOUSING.md wants for houses).

## Lockboxes and practice boxes

Offline and online alike:

- A **lockbox you make** (Tinkering) is locked at your Tinkering and **comes with its own key** in the pack (new with this change;
  the server journals the key with the box under `craft.tinkering`).
- **Unlock** with its key in the pack: at once, no skill. **Lock**: a box with a key needs that key; an old or shop-bought box
  without a key locks freely at lock 20, as before.
- **Pick lock**: a lockpick in the pack, `SF.LOCK_TIME` (2 s) standing still, then Lockpicking in the lock's window. A success
  opens it and marks who forced it; a failure breaks the lockpick three times in ten (journaled `lock.pick`).
- **Practice box**: Arm (power: its maker's Tinkering, else 20); Remove Trap needs 50 real Lockpicking and 50 real Detecting
  Hidden, shares the 10 s Remove Trap cooldown with chests, takes 2 s standing still, then Remove Trap in `SK.trapWindow(power)`.
  A failure springs it three times in ten: max(2, power / 10) damage, and it is disarmed.

Online messages: `lock { op: 'lock' | 'unlock' | 'pick' | 'arm' | 'untrap' | 'stop', item }` (the box's id, in your own pack). You
hear `combat { k: 'lock', op, ok, msg, item, ph?, dur?, sprung? }`; refusals are `combat { k: 'refused', what: 'lock', reason }`.
The welcome's `authoritative.locks` says the server does it. The Abilities page's Lockpicking and Remove Trap use a box in the pack
when no chest is beside you, as offline. Code: `server/src/world/locks.ts`, `World.lockCmd` / `boxStep`.

## The law

Picking a lock is never a crime by itself: in old-school UO only what is taken afterwards answers to the law (a body's first
90 s, a theft), and that is already the law's (`docs/design/PVP_LAW.md`). Today every lock a character can reach is a dungeon chest
or a box in its own pack; nobody can pick a box in someone else's pack (stealing takes the box, not its lock). House doors will be
`nopick` (HOUSING.md), so a key or a friend is the only way in.

## Left for later

- House doors and rekeying use this model since MP-08h-03 (`shared/housing.js lockOf`: `{ locked, keyId, nopick }`, docs/server/HOUSING.md); secure containers come with MP-08h-04.
- A tinker copying a key (HOUSING.md) and key rings.
- Forensic Evaluation on a picked lockbox in the pack works offline; online it reads chests only.
