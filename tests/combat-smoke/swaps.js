(async () => {
  S.MON.boar.dmg = [0, 0]; S.MON.boar.aggro = 0; S.MON.boar.speed = 0;   // targets that stay put (an idle boar wanders)
  const m = add('boar', 1, 0, 100000); P.sel = m; P.stam = 100;
  const until = (cond, max) => { for (let i = 0; i < (max || 200); i++) { if (cond()) return S.GT; S.update(.05); P.stam = 100; } return null; };
  // swap during recovery: sword blow, dagger on 0.5 s later → no swing until the dagger's full V1.1 interval (1.5 s at this DEX) from the equip
  equip('sword'); P.sw.ready = true; S.ACT.atk(); S.update(.05); const t0 = P.sw.t; step(.5); equip('dagger'); const tEq = S.GT, rdy = P.sw.ready, t1 = P.sw.t; const tNext = until(() => P.sw.t !== t1);
  out.swapDuring = { readyAfterEquip: rdy, wait: Math.round((tNext - tEq) * 100) / 100 };
  // weapon cycling: glaive blow, unequip (fists timer 2.25 s at DEX 45), re-equip when the fists are ready → the glaive still waits out its own delay from the blow (owner, 2026-12-27)
  P.armed = false; equip('glaive'); P.sw.ready = true; S.ACT.atk(); S.update(.05); const g0 = P.sw.t; S.ACT.uneq({ s: 'weapon' }); P.armed = false;
  const tReady = until(() => P.sw.ready); const it = P.pack.items.find(i => i.id === 'glaive'); S.ACT.equip({ u: it.uid }); S.ACT.atk(); const tg = P.sw.t, early = P.sw.ready; until(() => P.sw.t !== tg);
  out.cycle = { early, fistsReadyAfter: Math.round((tReady - g0) * 100) / 100, glaiveSwungAt: Math.round((P.sw.t - g0) * 100) / 100, ownDelay: S.swingDelayOf ? S.swingDelayOf(P) : SF.swingDelay(100, SF.WEAPONS.glaive, P.dex, 100) };
  // one readiness state through a new target and a held spell
  P.armed = false; step(7); const readyBefore = P.sw.ready; const m2 = add('boar', -1, 0, 100000); P.sel = m2; S.update(.05); const keptOnRetarget = P.sw.ready;
  SF.addItem(P.pack, SF.newItem('black_pearl', 3)); SF.addItem(P.pack, SF.newItem('nightshade', 3)); P.skills.magery.v = 1000; P.mana = 50; const book = P.pack.items.find(i => i.id === 'spellbook'); if (book) book.spells = SF.MAGERY.SPELLS.map(s => s.id);
  for (const b of [m, m2]) { b.pacified = 1e12; b.target = null; b.state = 'idle'; }   // both boars stand down first: a boar still fighting back could break the preparation (held came back false once on CI, not reproduced in 15 local runs)
  /* the cast must reach the hold: wait for it (a stow delay can push it past a fixed 0.8 s) and cast again after a fizzle or an
     interruption (Magery 100 is not a sure success, and a passing creature can still interrupt); what the check is about is the hold */
  const castWhy = []; for (let k = 0; k < 4 && !P.held; k++) { P.spellReadyAt = 0; P.mana = 50; P.prep = null; S.castSlot('magery.05'); until(() => P.held || !P.prep, 60); if (!P.held) castWhy.push(P.prep ? 'still preparing' : 'fizzled or interrupted'); }
  if (castWhy.length) console.log('swaps.js casts before the hold: ' + castWhy.join(', ')); const held = !!P.held, keptWhileHeld = P.sw.ready; S.ACT.atk(); S.update(.05); const swungWhileHeld = !P.sw.ready && !!P.held;
  out.readiness = { readyBefore, keptOnRetarget, held, keptWhileHeld, swungWhileHeld };
  // a prepared (not yet held) spell holds the swing
  P.armed = false; step(7); P.mana = 50; P.held = null; P.spellReadyAt = 0; S.castSlot('magery.05'); S.update(.05); S.ACT.atk(); S.update(.05); out.prepBlocks = P.sw.ready && !!P.prep;
  return out;
})()
