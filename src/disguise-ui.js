/* Shardfall disguise kits in the game (SBX-6; docs/design/DISGUISE_KITS.md). The rules are src/disguise.js (SF.DISGUISE).
   A tailor sells the kit; its backpack buttons put a disguise on (one use) and take it off. Offline the game judges it here;
   online the same buttons are item commands (disguise, undisguise) and the server answers with the status (src/online.js).
   The face others see: npName (overhead name) and gearOfActor (the body's look) read disguiseShownName / disguiseShownLook.
   Townsfolk who saw your crime remember the face you wore (src/law.js lawFace), so a new face is not known to them. */
const DG = { n: 0 };
const disguiseWorn = () => !!(P && P.mg && P.mg.disguise && P.mg.disguise.until > GT);
const disguiseShownName = () => disguiseWorn() ? P.mg.disguise.name : P.name;
const disguiseShownLook = () => disguiseWorn() && P.mg.disguise.look ? P.mg.disguise.look : P.look;
function disguiseItemActions(it) {
  if (it.id !== SF.DISGUISE.ID) return '';
  return btn('dgwear', disguiseWorn() && SF.DISGUISE.worn(P.mg) ? 'New face' : 'Disguise', { u: it.uid }) + (SF.DISGUISE.worn(P.mg) && disguiseWorn() ? btn('dgoff', 'Take off', {}) : '');
}
/* what the rules need to know about you now */
function disguiseCtx() {
  return { ghost: !!P.ghost, greenhand: typeof ghActive === 'function' && ghActive(), noto: LAW.flagged(aidOf(P), GT) ? 'criminal' : notoOf(P) || 'innocent', bearer: false, hidden: !!P.hidden,
    form: !!(P.mg && P.mg.form && P.mg.form.until > GT), fighting: GT - (P.lastCombat || -99) < SF.DISGUISE.FIGHT_S, real: P.name, look: P.look, taken: null, worn: P.mg && P.mg.worn };
}
function disguiseWear(uid) {
  if (typeof ONW !== 'undefined' && ONW) { const sid = owSidOf(uid); if (!sid) return log('That is not in your pack.', '#ffb070'); return void owItemCmd('disguise', { item: sid }); }
  const kit = P.pack.items.find(i => i.uid === +uid), r = SF.DISGUISE.wear(P.pack, kit, disguiseCtx(), Math.random);
  if (!r.ok) return log(r.reason, '#ffb070');
  const g = mgOf(P); g.disguise = SF.DISGUISE.state(r, GT, g); DG.n++;
  FX.push({ k: 'puff', x: P.x, y: P.y, t0: GT, dur: .6 }); log(SF.DISGUISE.LINES.worn(r.name, r.left), '#c8e0ff'); snd('ui.page'); save(); renderPanel();
}
/* the disguise ends (why: a SF.DISGUISE.LINES key); only a kit's disguise unless any is true */
function disguiseEnd(why, any) {
  if (!P || !P.mg || !P.mg.disguise || (!any && !P.mg.disguise.kit)) return false;
  if (typeof ONW !== 'undefined' && ONW) { if (why === 'off') owItemCmd('undisguise', {}); return false; }   // online the server ends it and says so
  P.mg.disguise = null; FX.push({ k: 'puff', x: P.x, y: P.y, t0: GT, dur: .5 }); if (SF.DISGUISE.LINES[why]) log(SF.DISGUISE.LINES[why], why === 'off' || why === 'time' ? '#c8e0ff' : '#ffb070'); return true;
}
function disguiseUi() {
  if (SHOPS.tailor && !SHOPS.tailor.includes(SF.DISGUISE.ID)) SHOPS.tailor.push(SF.DISGUISE.ID);
  Object.assign(ACT, { dgwear: d => disguiseWear(d.u), dgoff: () => { disguiseEnd('off'); renderPanel(); } });
}
