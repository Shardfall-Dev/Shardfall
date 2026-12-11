/* UOR-1e, lockboxes and keys online (docs/server/LOCKS.md): the tinker's lockbox and the trapped practice box in the backpack, as
   game.js itemSkill / lockUse / untrapUse / TASKS.lock / TASKS.disarm, on the one lock model of shared/locks.js (SF_LOCKS), which
   housing's doors and secure containers will use too.
   lock { op, item } (item: the box's sid, in the character's own backpack):
     · 'lock'   shuts a lockbox: one with a key (every box made since keys) needs that key in the pack, an old or shop box without
                one locks freely (game.js lockup);
     · 'unlock' opens a locked lockbox with its key in the pack, at once, no skill;
     · 'pick'   SF.LOCK_TIME standing still with a lockpick in the pack, then Lockpicking in SK.lockWindow(lockLvl); a success opens
                it (picked: who and when, for Forensic Evaluation), a failure breaks the lockpick three times in ten;
     · 'arm'    arms a practice box's trap (power: its maker's Tinkering, else 20);
     · 'untrap' Remove Trap on an armed practice box: 50 real Lockpicking and 50 real Detecting Hidden, the shared 10 s Remove Trap
                cooldown, 2 s standing still, then SK.trapWindow(power); a success disarms it, a failure springs it three times in
                ten (it snaps shut on the fingers: max(2, power / 10) damage, and is disarmed);
     · 'stop'   gives up a pick or a disarm under way.
   The character hears combat { k: 'lock', op, ok, msg, item, ph? } (ph 'begin' with dur when a pick or disarm starts, 'stop' when
   it ends early). Picking your own box is no crime; nobody can reach a box in another's pack (theft takes the box, not its lock). */
import LOCKS = require('../../../shared/locks');

export const BOX = { still: .35, untrapNeed: 50, untrapCd: 10, untrapTime: 2, power: 20, springMin: 2, springDiv: 10, breakTrap: .3 };
export const BOX_OPS = ['lock', 'unlock', 'pick', 'arm', 'untrap', 'stop'];
export interface BoxJob { op: 'pick' | 'untrap'; realm: string; sid: string; t1: number; x0: number; y0: number }
export const BOX_LINES = {
  notBox: 'That is not a lockbox.', notTrap: 'That is not a practice box.', gone: 'That item is gone.',
  armed: (p: number) => `You arm the box's trap (power ${p}).`, already: 'That box is already armed.',
  notArmed: 'That box is not armed. Arm it first.', disarmed: 'You disarm the practice box.', failTrap: 'You fail to safely remove the trap.',
  sprung: 'The practice box snaps shut on your fingers!', busy: 'You are already working at a lock.', moved: 'You moved, so the work stops.',
  untrapNeed: `Remove Trap needs ${BOX.untrapNeed} real Lockpicking and ${BOX.untrapNeed} real Detecting Hidden.`
};

/* the lockbox or practice box with this sid in the pack, if it is one */
export function boxOf(SF: any, ch: any, sid: string | undefined, kind: 'lockable' | 'trappable'): any | string {
  const it = sid && ch && ch.pack ? ch.pack.items.find((i: any) => i && i.sid === sid) : null;
  if (!it || !SF.ITEMS[it.id]) return BOX_LINES.gone;
  if (!SF.ITEMS[it.id][kind]) return kind === 'lockable' ? BOX_LINES.notBox : BOX_LINES.notTrap;
  return it;
}
/* why this op cannot start on this box now (before any job), or null */
export function boxRefusal(SF: any, ch: any, op: string, it: any): string | null {
  switch (op) {
    case 'lock': return LOCKS.lockRefusal(it, ch.pack.items);
    case 'unlock': return LOCKS.unlockRefusal(it, ch.pack.items);
    case 'pick': { const no = LOCKS.pickRefusal(it); if (no) return no === 'That is not locked.' ? 'That box is not locked. Lock it first.' : no; return SF.count(ch.pack, 'lockpick') ? null : LOCKS.LINES.noPick; }
    case 'arm': return it.armed ? BOX_LINES.already : null;
    case 'untrap': if (SF.SK.base(ch, 'lockpicking') < BOX.untrapNeed || SF.SK.base(ch, 'detectinghidden') < BOX.untrapNeed) return BOX_LINES.untrapNeed; return it.armed ? null : BOX_LINES.notArmed;
  }
  return 'Unknown lock command.';
}
/* the practice box's power and what a spring does */
export const boxPower = (it: any) => Math.max(1, Math.round(it.power || BOX.power));
export const springDamage = (it: any) => Math.max(BOX.springMin, Math.round(boxPower(it) / BOX.springDiv));
