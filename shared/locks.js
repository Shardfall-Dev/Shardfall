/* Shardfall locks and keys (SF_LOCKS): one lock model for every lockable thing, shared by the game (build.sh puts it into the
   page) and the server (the authority online). One pure file: no DOM, no network, no clock or dice of its own.
   Today it locks the tinker's lockbox; housing (docs/design/HOUSING.md §5.2: house doors, secure containers, rekeying) and later
   ship keys use the same model, so nothing here knows what kind of thing carries the lock.
   A lock is fields on the thing that carries it:
     · locked: true while shut;
     · lockLvl: how hard it is to pick (1–100; SF.SK.lockWindow teaches from lockLvl − 10 to lockLvl + 40); a tinker's box is as
       hard as its maker's Tinkering, a box from a shop or from before keys is 20 (DEFAULT_LVL);
     · keyId: which key fits ('k' and ten base-36 letters); a lock without one (an old save's box, a shop box) locks without a key
       and only a pick opens it, as before keys came;
     · nopick: true for a lock no pick can open (house doors, HOUSING.md: "House door locks cannot be picked");
     · picked: { by, at } who forced it last and when (Forensic Evaluation reads it).
   A key is an ordinary item (id 'key', never stacks): { keyId, lbl } where lbl says what it opens ('lockbox', later a house's
   name). It can be traded, stolen, looted and dropped like any item: a stolen key opens the lock (old-school, HOUSING.md).
   Old-school rules followed (docs/server/LOCKS.md has the sources and choices):
     · locking or unlocking with the right key is instant and needs no skill; a lock with a key needs that key to lock again;
     · picking needs a lockpick in the backpack and SF.LOCK_TIME seconds standing still, then Lockpicking is checked in the lock's
       window; a success opens it, a failure breaks the lockpick BREAK of the time (three in ten, as chests);
     · picking a lock is never a crime by itself (old UO: only what is taken afterwards answers to the law: a body's first
       seconds, a theft). Today every lock a character can reach is a dungeon chest or its own box. */
(function (root, factory) {
  const L = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else root.SF_LOCKS = L;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const L = { VERSION: '1.0.0' };
  L.KEY = 'key';            // the key item's id
  L.DEFAULT_LVL = 20;       // a lock with no level of its own (game.js lockup: it.lockLvl || 20)
  L.BREAK = .3;             // a failed pick breaks the lockpick three times in ten (game.js TASKS.lock)
  L.KEY_RE = /^k[0-9a-z]{10}$/;

  /* a new key id from a dice function rng() → [0, 1) (the server's seeded stream, or the game's R) */
  L.newKeyId = rng => { let s = 'k'; for (let i = 0; i < 10; i++) s += Math.floor(rng() * 36).toString(36); return s; };
  L.validKeyId = id => typeof id === 'string' && L.KEY_RE.test(id);
  L.level = lock => Math.max(1, Math.min(100, Math.round(lock && lock.lockLvl || L.DEFAULT_LVL)));
  /* does this key open this lock? */
  L.fits = (key, lock) => !!(key && lock && key.id === L.KEY && L.validKeyId(key.keyId) && key.keyId === lock.keyId);
  /* the first key in a list of items that opens this lock, or null */
  L.keyIn = (items, lock) => (lock && L.validKeyId(lock.keyId) && (items || []).find(i => L.fits(i, lock))) || null;
  /* the key item's own fields for this lock (SF.newItem(L.KEY, 1, L.keyFields(lock, 'lockbox'))) */
  L.keyFields = (lock, lbl) => ({ keyId: lock.keyId, lbl: String(lbl || 'lock').slice(0, 40) });
  /* a new lock with its own key: shut, at this level, with a fresh key id; the key's fields come back */
  L.fit = (lock, lvl, rng, lbl) => {
    lock.lockLvl = Math.max(1, Math.min(100, Math.round(lvl || L.DEFAULT_LVL))); lock.locked = true; lock.keyId = L.newKeyId(rng);
    return L.keyFields(lock, lbl);
  };
  /* what to show for a key (its label) */
  L.keyName = key => (key && key.lbl ? key.lbl.charAt(0).toUpperCase() + key.lbl.slice(1) + ' key' : 'Key');

  /* why this lock cannot be shut now by someone carrying `items`, or null */
  L.lockRefusal = (lock, items) => {
    if (!lock) return 'That cannot be locked.';
    if (lock.locked) return 'That is already locked.';
    if (L.validKeyId(lock.keyId) && !L.keyIn(items, lock)) return 'You need its key to lock it.';
    return null;
  };
  L.lock = lock => { lock.locked = true; if (!lock.lockLvl) lock.lockLvl = L.DEFAULT_LVL; };
  /* why this lock cannot be opened with a key now, or null */
  L.unlockRefusal = (lock, items) => {
    if (!lock) return 'That has no lock.';
    if (!lock.locked) return 'That is not locked.';
    if (!L.keyIn(items, lock)) return 'You have no key that fits this lock.';
    return null;
  };
  L.unlock = lock => { lock.locked = false; };
  /* why a pick cannot be tried on this lock, or null (the lockpick in the pack is the caller's: chests word it their own way) */
  L.pickRefusal = lock => {
    if (!lock) return 'That has no lock.';
    if (!lock.locked) return 'That is not locked.';
    if (lock.nopick) return 'This lock cannot be picked.';
    return null;
  };
  /* the pick landed: open, and who forced it when (Forensic Evaluation) */
  L.picked = (lock, by, at) => { lock.locked = false; lock.picked = { by: String(by || 'someone'), at }; };
  /* a failed pick: does the lockpick break? (roll: one draw from the dice) */
  L.breaks = roll => roll < L.BREAK;

  L.LINES = {
    yield: 'The lock quickly yields to your skill.',
    fail: 'You are unable to pick the lock.',
    broke: 'You broke the lockpick.',
    noPick: 'You need lockpicks.',
    lost: 'You no longer have a lockpick.',
    locked: lvl => 'You lock the box (lock ' + lvl + ').',
    unlocked: 'You turn the key and the lock opens.',
    moved: 'You moved, so the lock stays shut.'
  };
  return L;
});
