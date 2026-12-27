/* ================= The newcomer's one line of help (src/newtips.js, docs/design/NEWCOMER_TIPS.md) =================
   New-player QA, 2026-12-27 (NPE-07, NPE-13): how to fight, heal and put a thing on was said once in the message log and was gone under
   the first skill gains. So, for a Greenhand only, the errand line at the top left carries a second, smaller line: the one thing that
   helps now. It is worked out from what is going on and never waits to be pressed away: it goes when the thing is done, and "Stop
   tracking" in the journal switches it off with the other suggestions. Nothing here acts, changes a rule or is saved.
   - drillAbout(): an errand's own practice creature near you (the names stand back for it, game.js npOverlay)
   - newFight(touch): how THIS character fights. A mage who was told "press Space" boxed three rats with bare hands and lost
   - newTip(): the line, or '' */
const tipKey = (id, def) => { const v = typeof kbKeyOf === 'function' ? kbKeyOf(id, def) : def; return v ? (typeof kbLabel === 'function' ? kbLabel(v) : v.toUpperCase()) : ''; };
const tipPad = () => typeof GP !== 'undefined' && GP.on && GP.mode === 'pad';
/* the button of a thing: on a controller where the player has it now (padlayers.js), or where the Legacy layout has it; else its key */
const tipBtn = (id, key, old) => !tipPad() ? tipKey(id, key) : plLayered() ? plGlyphOf(id) || (Object.values(plLoad().taps).includes(id) ? plLoad().taps.rb === id ? 'RB' : 'LB' : '') : old;
let DRILL_NEAR = { t: -9, m: null };
function drillAbout() {
  if (GT - DRILL_NEAR.t < .25 && GT >= DRILL_NEAR.t) return DRILL_NEAR.m; DRILL_NEAR = { t: GT, m: null };
  if (!P || P.ghost) return null;
  for (const k in TUT_PRACTICE) { const c = TUT_PRACTICE[k]; if (!c.ease || gq(c.q).s !== 'active' || gqStep(c.q) !== c.step) continue; const m = marketRat(c.name); if (m && dist(m, P) < 14) return DRILL_NEAR.m = m; }
  return null;
}
/* the spell a character who is better at Magery than with what is in hand would throw: on the bar, within their skill, at one creature */
function tipSpell() {
  if (sv('magery') < 30 || sv('magery') <= sv(wDef().skill)) return null;
  const i = (P.hotbar || []).slice(0, 12).findIndex(h => { const s = h && h.k === 'spell' && SF.SPELL[h.id]; return s && s.effect === 'direct' && !s.radius && sv('magery') >= s.min; }); if (i < 0) return null;
  const sp = SF.SPELL[P.hotbar[i].id]; return { i, sp, n: sp.n, key: tipPad() ? tipBtn('spell:' + P.hotbar[i].id, '', '') || tipBtn('slot:' + (i + 1), '', '') : tipKey('slot:' + (i + 1), String(i + 1)), ready: P.mana >= sp.mp && sp.regs.every(r => SF.count(P.pack, r)) };
}
function newFight(touch) {
  const s = tipSpell(), w = wDef();
  if (s && tipPad() && s.key) return `Press ${tipBtn('act:cycle', '', 'RT')} to pick one, then ${s.key} for ${s.n}, and ${tipBtn('tgt:current', '', '') || s.key} to throw it.`;
  if (s && !tipPad()) return touch ? `Tap one, then tap ${s.n} on your bar, and once more to throw it.` : `Press ${tipKey('act:cycle', 'q')} to pick one, then ${s.key} for ${s.n}, and ${s.key} again to throw it.`;
  const a = touch ? 'Attack' : tipBtn('act:arm', ' ', 'X');
  return w.ranged || w.skill === 'archery' ? `Press ${a} and stand still: you shoot by yourself.` : `Press ${a} and walk up to one: you strike by yourself.`;
}
const tipTouch = () => !tipPad() && !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
/* what Interact would do here, when it is a person, a body with something in it or a door (interact and owInteractNear decide it the same way) */
function tipInteract() {
  const e = tipTouch() ? 'Interact' : tipBtn('act:interact', 'e', 'A'); if (!e || P.ghost || !canInteract()) return '';
  const body = o => o.kind === 'corpse' && !o.gone && !drillBody(o) && (o.full || (o.cont && o.cont.items.length)) && dist(o, P) <= 2, sel = P.sel;
  const o = sel && !sel.gone && (sel.kind === 'npc' ? dist(sel, P) <= 2.5 : body(sel)) ? sel : errandPerson() || [...ents].filter(body).sort((a, b) => dist(a, P) - dist(b, P))[0];
  if (o) { const nm = tgtActName(o); return o.kind === 'corpse' ? `${e}: loot the ${nm}` : los(P, o) ? `${e}: talk to ${nm}` : `${nm} is out of sight: walk round to them.`; }
  const d = nearDoor(); return d && !nearerThanDoor(d, doorDist(d)) ? `${e}: ${d.open ? 'close' : 'open'} the door` : '';
}
const TIP_WEAR = ['leather_cap', 'leather_gloves', 'leather_leggings'];
const tipWear = i => !!i && TIP_WEAR.includes(i.id) && !P.equip[SF.ITEMS[i.id].slot];
function newTip() {
  if (!P || LEAD.off || !ghActive()) return ''; const touch = tipTouch(), foe = drillAbout();
  if (P.ghost) { const r = nearestRes(), e = touch ? 'Interact' : tipBtn('act:interact', 'e', 'A'); return !r || !e ? '' : Math.hypot(r.x - P.x, r.y - P.y) <= 2.5 ? `Press ${e} to live again.` : `Follow the golden arrow, then press ${e} there to live again.`; }
  if (foe) {
    if (P.hp < SF.maxHp(P) * .5 && SF.count(P.pack, 'bandage')) return P.bandage ? 'The bandage is going on. It takes a few seconds.' : touch ? 'Hurt? Tap Bandage on your bar.' : `Hurt? Press ${tipBtn('act:firstaid', 'f', '▼')} to bandage yourself.`;
    const s = tipSpell(); if (s && (s.ready || P.prep || P.held)) return P.prep ? `${s.n} is coming...` : P.held ? (touch ? `Now tap the ${foe.type === 'rat' ? 'rat' : 'thief'}.` : tipPad() ? `${tipBtn('tgt:current', '', '') || s.key} throws it at the one you picked.` : P.sel && P.sel.kind === 'mon' ? `${s.key} again throws it.` : `${tipKey('act:cycle', 'q')} picks a ${foe.type === 'rat' ? 'rat' : 'target'}.`) : newFight(touch);
    if (P.armed) { const t = P.armT || P.sel, w = wDef(); return t && dist(t, P) > (w.reach || 1) + .3 ? 'Attack is on. Walk up to it.' : 'You strike by yourself. Stay beside it.'; }
    return newFight(touch);
  }
  const it = !inCombat() && P.pack.items.find(tipWear);
  if (it) return `Put on the ${SF.ITEMS[it.id].n.toLowerCase()}: ${touch ? 'tap Bag, tap' : tipPad() ? `${plLayered() ? 'hold LB and RB and press B' : 'press LB'}, pick` : `press ${tipKey('ui:bag', 'b')}, click`} it, then Equip.`;
  return (P.cx.abAud || {}).n > 0 && Object.keys(gqAll()).length > 4 ? '' : tipInteract();   // by the fifth errand the door and the talk are known
}
function newTipHud(ob) {
  let el = ob.querySelector('small'); const t = ob.hidden ? '' : newTip();
  if (!el) { if (!t) return; el = document.createElement('small'); ob.appendChild(el); }
  if (el._t !== t) { el._t = t; el.textContent = t; el.hidden = !t; }
  if (PANEL === 'bag') for (const b of document.querySelectorAll('#panel [data-a=baginspect]')) b.classList.toggle('tipwear', ghActive() && !LEAD.off && tipWear(P.pack.items.find(x => x.uid === +b.dataset.u)));
}
