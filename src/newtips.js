/* ================= The newcomer's one line of help (src/newtips.js, docs/design/NEWCOMER_TIPS.md) =================
   New-player QA, 2026-12-27 (NPE-07, NPE-13): how to fight, heal and put a thing on was said once in the message log and was gone under
   the first skill gains. So, for a Greenhand only, the errand line at the top left carries a second, smaller line: the one thing that
   helps now. It is worked out from what is going on and never waits to be pressed away: it goes when the thing is done, and "Stop
   tracking" in the journal switches it off with the other suggestions. Nothing here acts, changes a rule or is saved.
   - drillAbout(): an errand's own practice creature near you (the names stand back for it, game.js npOverlay)
   - newFight(touch, foe): how THIS character fights. A mage who was told "press Space" boxed three rats with bare hands and lost
   - tipBtn / tipNone: the button a thing has now, or the words for "none" (another controller set, or Options). Never "Press  and..."
   - newTip(): the line, or '' */
const tipKey = (id, def) => { const v = typeof kbKeyOf === 'function' ? kbKeyOf(id, def) : def; return v ? (typeof kbLabel === 'function' ? kbLabel(v) : v.toUpperCase()) : ''; };
const tipPad = () => typeof GP !== 'undefined' && GP.on && GP.mode === 'pad';
/* where a thing is on the controller in the player's hands, or '' (QA356-02, -03). Layered: the global buttons, the set in play, the bumper taps,
   then what a held bumper always does (padlayers.js). Legacy: its own table (gamepad.js GP_MAP); a bar slot only while the D-pad shows it */
const TIP_LEGACY = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 7: 'RT', 8: 'View', 9: 'Menu', 11: 'R3', 12: 'D-pad up', 13: 'D-pad down', 14: 'D-pad left', 15: 'D-pad right' };
function tipPadBtn(id) {
  const m = /^slot:(\d+)$/.exec(id), v = m ? +m[1] - (P.hbPage || 0) * 3 : 0, vis = v >= 1 && v <= 3 ? 'vis:' + v : '';   // the three slots the D-pad has now (keys.js inputVis)
  if (!plLayered()) { const j = Object.keys(GP_MAP).find(k => GP_MAP[k].act && (GP_MAP[k].act === id || GP_MAP[k].act === vis)); return j ? TIP_LEGACY[j] || '' : ''; }
  const at = plGlyphOf(id) || (vis && plGlyphOf(vis)); if (at) return at;
  const taps = plLoad().taps, held = (o, l) => { const b = o && Object.keys(o).find(k => (Array.isArray(o[k]) ? o[k][0] : o[k]) === id); return b ? l + '+' + (PL_DIRS.includes(b) ? 'D-pad ' + b : b.toUpperCase()) : ''; };
  return taps.rb === id ? 'RB' : taps.lb === id ? 'LB' : typeof PL_RB === 'undefined' ? '' : held(PL_RB, 'RB') || held(PL_LB, 'LB') || held(PL_CHORD, 'LB+RB');
}
/* the button of a thing: on a controller where the player has it now, else its key. '' when nothing does it: then say tipNone, never a blank */
const tipBtn = (id, key) => !tipPad() ? tipKey(id, key) : tipPadBtn(id);
/* nothing in reach does it. Another controller set may have it; else where to give it one. Nothing is ever bound for the player */
function tipOther(ids, what) {
  if (!tipPad() || !plLayered()) return ''; const c = plLoad(), a = c.active, i = c.sets ? [(a + 1) % 3, (a + 2) % 3].find(k => PL_LAYERS.some(L => Object.values(c.sets[k][L] || {}).some(x => ids.includes(x)))) : undefined;
  return i === undefined ? '' : `${what} is in the ${c.sets[i].name} set: hold LB and RB and press D-pad ${i === (a + 1) % 3 ? 'right' : 'left'}.`;
}
const tipNone = (id, what) => tipOther([id], what) || `${what} has no ${tipPad() ? 'button' : 'key'} now: give it one in Options, Controls.`;
let DRILL_NEAR = { t: -9, m: null };   // own: the step counts only your own blade, mace or spear (Hale's rats, the skeleton), no spell and no bow
function drillAbout() {
  if (GT - DRILL_NEAR.t < .25 && GT >= DRILL_NEAR.t) return DRILL_NEAR.m; DRILL_NEAR = { t: GT, m: null };
  if (!P || P.ghost) return null;
  for (const k in TUT_PRACTICE) { const c = TUT_PRACTICE[k]; if (gq(c.q).s !== 'active' || gqStep(c.q) !== c.step) continue; const m = marketRat(c.name); if (m && dist(m, P) < 14) { DRILL_NEAR.own = !GQD[c.q].steps[c.step].any; return DRILL_NEAR.m = m; } }
  return null;
}
/* the spell a character who is better at Magery than with what is in hand would throw: within their skill, at one creature, in their book.
   One they can pay for now comes before one they cannot (QA356-01), one on the bar before one only in the book.
   ready: it can be cast now; lack: what is missing, in words */
const tipDirect = s => !!s && s.effect === 'direct' && !s.radius && sv('magery') >= s.min;
const tipLack = sp => { const r = sp.regs.filter(x => !SF.count(P.pack, x)); return r.length ? 'no ' + r.map(x => SF.ITEMS[x].n.toLowerCase()).join(' and no ') : P.mana < sp.mp ? `not enough mana (${sp.mp})` : ''; };
function tipSpellAt(id, i) {
  const sp = SF.SPELL[id], lack = tipLack(sp), k = i < 0 ? tipBtn('spell:' + id, null) : tipPad() ? tipBtn('spell:' + id) || tipBtn('slot:' + (i + 1)) : tipKey('slot:' + (i + 1), String(i + 1)) || tipKey('spell:' + id, null);
  return { i, id, sp, n: sp.n, key: k, ready: !lack, lack };
}
function tipSpell() {
  if (sv('magery') < 30 || sv('magery') <= sv(wDef().skill)) return null;
  const book = SF.MAGERY.bookSpells(P.pack), can = id => tipDirect(SF.SPELL[id]) && (SF.SPELL[id].legacy || book.has(id)), L = [];
  (P.hotbar || []).slice(0, 12).forEach((h, i) => { if (h && h.k === 'spell' && can(h.id)) L.push(tipSpellAt(h.id, i)); });
  if (!L.length) for (const id of book) if (can(id)) L.push(tipSpellAt(id, -1));
  const by = f => L.find(s => f(s) && s.key) || L.find(f); return by(s => s.ready) || by(() => true) || null;
}
/* how the weapon in hand fights */
function tipArm(touch) {
  const w = wDef(), a = touch ? 'Attack' : tipBtn('act:arm', ' ');
  return !a ? tipNone('act:arm', 'Attack') : w.ranged || w.skill === 'archery' ? `Press ${a} and stand still: you shoot by yourself.` : `Press ${a} and walk up to one: you strike by yourself.`;
}
/* the press that throws a spell already in hand at the one picked */
const tipThrow = s => tipBtn('tgt:current', 't') || s.key;
function newFight(touch, foe) {
  const s = tipSpell(); if (!s) return tipArm(touch);
  if (!s.ready) { const t = `${s.n}: ${s.lack}. ${/^no /.test(s.lack) ? '' : 'It comes back with rest. '}`; return t + (/^Press /.test(tipArm(touch)) ? 'Or p' + tipArm(touch).slice(1) : tipArm(touch)); }
  if (touch) return s.i < 0 ? `Tap one, then open Spells and tap ${s.n}.` : `Tap one, then tap ${s.n} on your bar, and once more to throw it.`;
  if (!s.key) return tipOther(['spell:' + s.id].concat(s.i < 0 ? [] : 'slot:' + (s.i + 1)), s.n) || `${s.n} suits you best. ${tipPad() ? s.i < 0 ? 'Cast it from your spellbook, or give it a button' : `It is in bar slot ${s.i + 1}, out of the D-pad’s reach: move it to slots 1 to 3, or give it a button` : 'Cast it from your spellbook, or give it a key'} in Options, Controls.`;
  const again = !tipPad() ? `${s.key} again` : tipThrow(s), cyc = tipBtn('act:cycle', 'q'), it = P.sel, up = !!foe && !!it && it.kind === 'mon' && !it.gone && !it.dead && it.hp > 0;
  if (up && it.name === foe.name) return `The ${foe.name} is picked. Press ${s.key} for ${s.n}, then ${again} to throw it.`;
  if (!cyc) return tipNone('act:cycle', 'Next hostile');
  if (up) return `You have picked the ${tgtActName(it)}. ${cyc} moves on to the next, the ${foe.name} among them.`;
  return `Press ${cyc} to pick one, then ${s.key} for ${s.n}, and ${again} to throw it.`;
}
const tipTouch = () => !tipPad() && !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
/* what Interact would do here, when it is a person, a body with something in it or a door (interact and owInteractNear decide it the same way) */
function tipInteract() {
  const e = tipTouch() ? 'Interact' : tipBtn('act:interact', 'e'); if (P.ghost || !canInteract()) return '';
  const body = o => o.kind === 'corpse' && !o.gone && !drillBody(o) && (o.full || (o.cont && o.cont.items.length)) && dist(o, P) <= 2, sel = P.sel;
  const o = sel && !sel.gone && (sel.kind === 'npc' ? dist(sel, P) <= 2.5 : body(sel)) ? sel : errandPerson() || [...ents].filter(body).sort((a, b) => dist(a, P) - dist(b, P))[0];
  const no = () => tipNone('act:interact', 'Interact');
  if (o) { if (!e) return no(); const nm = tgtActName(o); return o.kind === 'corpse' ? `${e}: loot the ${nm}` : los(P, o) ? `${e}: talk to ${nm}` : `${nm} is out of sight: walk round to them.`; }
  const d = nearDoor(); return d && !nearerThanDoor(d, doorDist(d)) ? e ? `${e}: ${d.open ? 'close' : 'open'} the door` : no() : '';
}
const TIP_WEAR = ['leather_cap', 'leather_gloves', 'leather_leggings'];
const tipWear = i => !!i && TIP_WEAR.includes(i.id) && !P.equip[SF.ITEMS[i.id].slot];
function newTip() {
  if (!P || LEAD.off || !ghActive()) return ''; const touch = tipTouch(), foe = drillAbout();
  if (P.ghost) { const r = nearestRes(), e = touch ? 'Interact' : tipBtn('act:interact', 'e'); return !r ? '' : !e ? tipNone('act:interact', 'Interact') : Math.hypot(r.x - P.x, r.y - P.y) <= 2.5 ? `Press ${e} to live again.` : `Follow the golden arrow, then press ${e} there to live again.`; }
  if (foe) {
    if (P.hp < SF.maxHp(P) * .5 && SF.count(P.pack, 'bandage')) { const b = touch ? '' : tipBtn('act:firstaid', 'f'); return P.bandage ? 'The bandage is going on. It takes a few seconds.' : touch ? 'Hurt? Tap Bandage on your bar.' : b ? `Hurt? Press ${b} to bandage yourself.` : 'Hurt? ' + tipNone('act:firstaid', 'Bandage'); }
    const own = DRILL_NEAR.own; if (own && !tutMelee(wDef())) return 'Only your own blade, mace or spear counts here: take one in hand.';   // a mage was told to throw a spell at Hale's rats, and nothing counted (2026-12-30)
    if (P.prep) return `${P.prep.sp.n} is coming...`;
    if (!own && P.held && P.held.sp.hostile) { const h = P.held.sp, hs = tipSpellAt(h.id, (P.hotbar || []).slice(0, 12).findIndex(x => x && x.k === 'spell' && x.id === h.id)), sel = P.sel && P.sel.kind === 'mon', c = tipBtn('act:cycle', 'q'), t = tipPad() ? tipThrow(hs) : hs.key ? hs.key + ' again' : tipThrow(hs);
      return touch ? `Now tap the ${foe.name}.` : !sel ? c ? `${c} picks a target for ${h.n}.` : tipNone('act:cycle', 'Next hostile') : t ? `${t} throws ${h.n} at the ${tgtActName(P.sel)}.` : tipNone('tgt:current', 'Target current'); }
    if (!own) { const s = tipSpell(); if (s && s.ready) return newFight(touch, foe); }   // also while the swings are on: a mage struck first is armed by the blow
    if (P.armed) { const t = P.armT || P.sel, w = wDef(), far = !!t && dist(t, P) > (w.reach || 1) + (w.ammo ? .3 : .05);   // the swing's own reach (shared with the server's): at 1.6 m from a rat with a sword the line said "Stay beside it" and nothing struck
      if (w.ammo) return !SF.count(P.pack, w.ammo) ? `You have no ${w.ammo}s left. Take another weapon in hand.` : far ? 'Attack is on. Walk nearer.' : t && !los(P, t) ? 'Something is in the way. Step to one side.' : 'You shoot by yourself. Stand still.';   // an archer was told to stay beside it
      return far ? 'Attack is on. Walk up to it.' : 'You strike by yourself. Stay beside it.'; }
    return own ? tipArm(touch) : newFight(touch, foe);
  }
  { const b = !errandPerson() && thiefBody(), t = b === false || b && dist(b, P) <= 2 ? tipInteract() : ''; if (t) return t; }   // beside the one, or the body, the errand line names: what to press comes before the cap
  const it = !inCombat() && P.pack.items.find(tipWear);
  if (it) return `Put on the ${SF.ITEMS[it.id].n.toLowerCase()}: ${touch ? 'tap Bag, tap' : tipPad() ? `${plLayered() ? 'hold LB and RB and press B' : 'press LB'}, pick` : tipKey('ui:bag', 'b') ? `press ${tipKey('ui:bag', 'b')}, click` : 'open your Bag, click'} it, then Equip.`;
  return (P.cx.abAud || {}).n > 0 && Object.keys(gqAll()).length > 4 ? '' : tipInteract();   // by the fifth errand the door and the talk are known
}
function newTipHud(ob) {
  let el = ob.querySelector('small'); const t = ob.hidden ? '' : newTip();
  if (!el) { if (!t) return; el = document.createElement('small'); ob.appendChild(el); }
  if (el._t !== t) { el._t = t; el.textContent = t; el.hidden = !t; }
  if (PANEL === 'bag') for (const b of document.querySelectorAll('#panel [data-a=baginspect]')) b.classList.toggle('tipwear', ghActive() && !LEAD.off && tipWear(P.pack.items.find(x => x.uid === +b.dataset.u)));
}
