// SF-QA-007: spell-owned invisibility ends cleanly at expiry; independent skill Hiding is not touched
(async () => {
  const S = window.__SF, P = S.P, SF = S.SF, MG = SF.MAGERY; const out = {};
  const step = (sec) => { for (let i = 0; i < Math.round(sec / .05); i++) S.update(.05); };
  for (let k = 0; k < 400; k++) { const x = 120 + (k % 20) * 3, y = 270 + Math.floor(k / 20) * 3; let ok = true; for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) if (S.BLK[S.tAt(x + dx, y + dy)] || S.tAt(x + dx, y + dy) === S.T.WA) ok = false; if (ok && !S.protAt(x, y)) { P.x = x + .5; P.y = y + .5; break; } }
  const bk = P.pack.items.find(i => i.id === 'spellbook'); if (bk) bk.spells = MG.SPELLS.map(x => x.id);
  P.skills.magery.v = 1000; P.hp = SF.maxHp(P);
  // every roll is pinned: an unpinned notice or reveal roll during the 10 s steps could end the veil early (flaky .recast on #221), and an unpinned prepare roll could fizzle a cast
  S.setRng(() => .5);
  // a wild creature that walks into the spot hits you during the prepare and interrupts it (damagePlayer), so clear the living ones nearby first
  const clearNear = () => { for (const e of [...S.ents]) if (e !== P && e.x !== undefined && Math.hypot(e.x - P.x, e.y - P.y) < 30) S.rmEnt(e); };
  clearNear();
  // the cast's prepare and release rolls use the success side, so a fizzle never leaves no held spell
  const cast = (id, t) => { clearNear(); S.setRng(() => .01); try { P.mana = 200; P.spellReadyAt = 0; P.held = null; S.castSlot(id); step(MG.SPELL[id].prep + .1); if (!P.held) return 'self-released'; return S.releaseHeld(t); } finally { S.setRng(() => .5); } };
  const veil = () => { for (let i = 0; i < 8 && !(P.mg.invis > S.GT); i++) cast('magery.44', P); };   // a cast can fizzle; retry until the veil is on
  const clean = () => { P.hidden = false; P.mg.invis = 0; P.armed = false; };
  // 1. plain cast, stand still to expiry: hidden at minus epsilon, visible once it has ended
  clean(); veil(); out.cast = P.hidden && P.mg.invis > S.GT;
  const left = P.mg.invis - S.GT; step(left - .5); out.beforeExpiry = P.hidden; step(1); out.afterExpiry = P.hidden; out.flagCleared = !P.mg.invis;
  // 2. a creature that lost you at the cast finds you again after expiry
  clean(); veil(); const m = S.spawnMon('hound', 4, 0); m.target = null;   // the hound arrives after the veil, so it never saw the cast
  // it wanders while you are veiled (sometimes past its 9 m aggro range, which made this check flaky): just before the veil ends, put it back where it arrived, still unaware
  step(P.mg.invis - S.GT - .3); const unaware = m.target !== P; m.x = P.x + 4; m.y = P.y; m.target = null; step(.4); for (let i = 0; i < 100 && m.target !== P; i++) step(.05); out.hunted = unaware && m.target === P; S.rmEnt(m); P.hp = SF.maxHp(P);
  // 3. Hiding learned the skill way before the cast stays after the spell ends
  clean(); P.hidden = true; P.stepBudget = 5; veil(); step(P.mg.invis - S.GT + 1); out.skillHideKept = P.hidden; out.skillFlagGone = !P.mg.invis;
  // 4. manual reveal while invisible clears the veil flag, a fresh Hiding afterwards is untouched by it
  clean(); veil(); S.update(.05); P.hidden = false; step(.1); out.manualCleared = !P.mg.invis; P.hidden = true; P.stepBudget = 5; step(2); out.rehideKept = P.hidden;
  // 5. recast refreshes the timer, one expiry only
  clean(); veil(); step(10); const t1 = P.mg.invis; for (let i = 0; i < 8 && P.mg.invis <= t1; i++) cast('magery.44', P); out.recast = P.mg.invis > t1 && P.hidden; step(P.mg.invis - S.GT + 1); out.recastEnds = !P.hidden;
  // 6. moving still ends it at once
  clean(); veil(); P.x += .3; step(.1); out.moved = P.hidden;
  clean(); S.setRng(null); return out;
})()
