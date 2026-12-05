/* MP-05-06b: active meditation and learning a scroll into the spellbook, online (docs/server/MAGIC.md "Meditation and
   learning scrolls"). The game's own rules, read from the shared files:
     · meditate (game.js meditate): not at full mana, 5 s between tries (SK.MED.delay), not within 3 s of a blow
       (SF.MEDITATE_DELAY), nothing in the hands; the Meditation check against how empty the mana is (SK.medWindow); armour
       that hinders meditation by SK.MED.armorBlocks or more stops it after the check. While it lasts, after SF.MEDITATE_SETTLE s,
       mana comes back at the active rate (SK.manaRegen active). Moving, a blow, preparing a spell, hiding, death or full mana
       end it (game.js onPlayerMoved, damagePlayer, castSlot, hide, playerDies, the mana tick).
     · learn (magic.js mlearn, MG.learn): a spell scroll from the pack goes into the first spellbook in the pack, once; the
       scroll is used up. */
export interface Meditating { t0: number; x0: number; y0: number }
/* kept on the character's casting state (a.mg), never saved: med (the trance), medReady (the next try), hitAt (the last blow) */
export interface Meditation { med?: Meditating | null; medReady?: number; hitAt?: number }

export const MED_LINES = {
  peace: 'You are at peace.',
  moved: 'You stop meditating.',
  broken: 'Your meditation is broken.',
  focus: 'You lose your focus.',
  begin: 'You enter a meditative trance. Moving or acting stops it.',
  fail: 'You cannot focus your concentration.',
  armour: 'Regenerative forces cannot penetrate your armor.' };

/* what stops a try before the check (game.js meditate, in its order); null: the check is rolled */
export function refuseMeditate(SF: any, ch: any, mana: number, m: Meditation, now: number, ghost: boolean): string | null {
  if (ghost) return 'Ghosts cannot meditate.';
  if (mana >= SF.maxMana(ch)) return MED_LINES.peace;
  if (m.med) return 'You are already meditating.';
  if (now < (m.medReady ?? -1e9)) return `You must wait to meditate again (${Math.ceil((m.medReady as number) - now)} s).`;
  if (now - (m.hitAt ?? -1e9) < SF.MEDITATE_DELAY) return 'You cannot focus your concentration under fire.';
  if (ch.equip && (ch.equip.weapon || ch.equip.shield)) return 'You cannot meditate with anything in your hands.';
  return null;
}
/* the window of the check: how empty the mana is (SK.medWindow of the percentage) */
export function medWindow(SF: any, ch: any, mana: number): [number, number] { return SF.SK.medWindow(mana / SF.maxMana(ch) * 100); }
/* armour that hinders meditation too much stops the trance (game.js meditate: EQ.effective(P).med >= SK.MED.armorBlocks) */
export function armourBlocks(SF: any, ch: any): boolean { let med = 0; try { med = SF.EQ.effective(ch).med || 0; } catch { med = 0; } return med >= SF.SK.MED.armorBlocks; }
/* the active rate holds once the trance has settled (game.js: GT - P.meditating.t0 > SF.MEDITATE_SETTLE) */
export const medActive = (SF: any, m: Meditation, now: number) => !!(m.med && now - m.med.t0 > SF.MEDITATE_SETTLE);

/* magic.js mlearn / MG.learn: the scroll the player chose (its item) into the first spellbook in the pack. Returns the spell, or the
   refusal. Nothing changes on a refusal. */
export function learnRefusal(SF: any, ch: any, it: any): { sp: any; book: any } | string {
  const MG = SF.MAGERY;
  if (!it || !ch.pack.items.includes(it)) return 'That scroll is not in your backpack.';
  const sp = MG.SPELLS.find((s: any) => s.scroll === it.id); if (!sp) return 'That is not a spell scroll.';
  const book = ch.pack.items.find((b: any) => b.id === 'spellbook'); if (!book) return 'You need a spellbook in your pack.';
  if ((book.spells || []).includes(sp.id)) return sp.n + ' is already in your book.';
  return { sp, book };
}
