(async () => {
  // Batch 03 Stage 2 (B03-007, B03-010): every damage event is credited to the weapon that dealt it, and a dead attacker takes no actions.
  //  - B03-007: an arrow loosed from a bow and landing after the archer has switched to a sword is a bow kill. Hale's yard drill
  //    (BW1, "a rat counts only if your own steel kills it") must not count it; the sword that was never swung must not wear.
  //  - B03-010: an arrow whose archer died while it was in the air is lost (the shot needs a living archer at landing, as it already
  //    needs one who has not moved and still sees the target). A blow resolved for an attacker that is already dead (a creature's bolt
  //    already in the air) deals its damage and nothing else: no proc, no venom charge, no skill gain, no weapon wear.
  S.MON.rat.dmg = [0, 0]; S.MON.rat.aggro = 0; S.MON.rat.speed = 0; S.MON.boar.dmg = [0, 0]; S.MON.boar.aggro = 0; S.MON.boar.speed = 0;
  const addr = (...a) => Object.assign(add(...a), { quest: 'yard' });   // the drill counts practice rats only (B03-001)
  const q = S.Q; q.guild = q.guild || {}; q.guild.BW1 = { s: 'active', p: [], at: S.GT };   // Hale's drill is on the yard-rats step
  const drill = () => q.guild.BW1.p[1] || 0, fresh = () => { q.guild.BW1.p = []; };   // each scenario starts the step at 0 (it caps at 2)
  const skills = () => ({ tactics: P.skills.tactics.v, anatomy: P.skills.anatomy.v });
  const rid = e => { e.gone = true; const i = S.ents.indexOf(e); if (i >= 0) S.ents.splice(i, 1); };

  // 1. control: a rat killed by a sword blow counts for the drill
  { const sw = equip('sword'); S.skipGT(SF.PROC.SWAP_LOCK + .1); const r = addr('rat', 1, 0, 1); P.sel = r; P.sw.ready = true; P.stam = 100;
    S.setRng(() => .01); S.swingAt(P, r); S.setRng(null);
    out.swordKill = { ratDead: !!r.dead, drill: drill(), swordWorn: sw.cond < 100 }; rid(r); }

  // 2. B03-007: a lethal arrow, then a switch to a sword before it lands
  { fresh(); const bow = equip('shortbow'); give('arrow', 5); const r = addr('rat', 6, 0, 1); P.sel = r; P.sw.ready = true; P.movedAt = -99; P.stam = 100;
    S.setRng(() => .01); const fired = S.swingAt(P, r); const sw = equip('sword'); const swCond = sw.cond, bowCond = bow.cond;
    for (let i = 0; i < 22; i++) { S.update(.05); P.movedAt = -99; } S.setRng(null);
    out.arrowThenSword = { fired, ratDead: !!r.dead, drill: drill(), swordUntouched: sw.cond === swCond, bowWorn: bow.cond < bowCond }; rid(r); }

  // 3. B03-007 the other way: a sword kill straight after a bow swap still counts (the weapon that dealt the blow decides)
  { fresh(); equip('shortbow'); const sw = equip('sword'); S.skipGT(SF.PROC.SWAP_LOCK + .1); const r = addr('rat', 1, 0, 1); P.sel = r; P.sw.ready = true; P.stam = 100;
    S.setRng(() => .01); S.swingAt(P, r); S.setRng(null);
    out.swordAfterBow = { ratDead: !!r.dead, drill: drill(), swordWorn: sw.cond < 100 }; rid(r); }

  // 3b. B03-007: physical kills that are not a weapon blow (a snare trap, Rebounding Armor's recoil, a cinder flask) with a sword in hand do not count
  { fresh(); equip('sword'); const d0 = drill(); const r1 = addr('rat', 1, 0, 1), r2 = addr('rat', 1, 1, 1), r3 = addr('rat', 2, 0, 1);
    S.damageMon(r1, 5, 'phys', P, { quiet: 1 }); S.damageMon(r2, 5, 'phys', P); S.damageMon(r3, 5, 'phys', P, { area: 1 });
    out.nonWeaponKills = { dead: [r1, r2, r3].every(r => r.dead), drill: drill() - d0 }; [r1, r2, r3].forEach(rid); }

  // 3c. proc resolution: a second foe killed by the crescent blade's wide arc or Cleave is still that blade's kill (secondary damage carries its weapon)
  { fresh(); const cb = equip('crescentblade'); S.skipGT(SF.PROC.SWAP_LOCK + .1); const ch = SF.PROC.chance; SF.PROC.chance = () => 1;
    const r1 = addr('rat', 1, 0, 1e4), r2 = addr('rat', 1.2, .6, 1); r2.lastHitBy = P; r2.target = P;
    try { S.setRng(() => .01); S.applyBlow(S.fighter(P), r1); } finally { S.setRng(null); SF.PROC.chance = ch; }
    out.procKill = { weapon: cb.id, mainAlive: !r1.dead, secondDead: !!r2.dead, drill: drill() }; rid(r1); rid(r2); }

  // 4. B03-010: a blow resolved for an attacker that is already dead (taken at release, applied after death): damage only
  { const dag = equip('dagger'); dag.venom = { tier: 3, charges: 5 }; S.skipGT(SF.PROC.SWAP_LOCK + .1); const m = add('boar', 1, 0, 1e5); m.pacified = S.GT + 1e4;
    const A = S.fighter(P); const live = S.fighter(P);
    S.setRng(() => .01); const r0 = S.applyBlow(live, m); S.setRng(null);   // control: the same blow from a living attacker wears, gains and poisons
    out.liveAttacker = { wounded: !!(r0 && r0.final > 0), charges: dag.venom && dag.venom.charges, poisoned: !!m.poison };
    m.poison = null; dag.venom = { tier: 3, charges: 5 }; dag.cond = 100;
    P.hp = SF.maxHp(P); S.damagePlayer(1e6, m, 'phys'); const ghost = !!P.ghost;
    const sk0 = skills(), hp0 = m.hp, cd0 = JSON.stringify(P.procCd || {});
    S.setRng(() => .01); const r1 = S.applyBlow(A, m); S.setRng(null);
    out.deadAttacker = { ghost, damage: hp0 - m.hp > 0 && !!(r1 && r1.final > 0), charges: dag.venom && dag.venom.charges, poisoned: !!m.poison, dagCond: dag.cond,
      noGain: JSON.stringify(skills()) === JSON.stringify(sk0), noProc: JSON.stringify(P.procCd || {}) === cd0 };
    rid(m); }

  // 5. B03-010: the archer dies while the arrow is in the air: the arrow is lost (no damage, no wear, no gain, no kill credit to a ghost)
  { P.ghost = false; P.hp = SF.maxHp(P); P.x = Math.floor(P.x) + .5; const bow = equip('shortbow'); give('arrow', 5); S.skipGT(SF.PROC.SWAP_LOCK + .1);
    const m = add('boar', 6, 0, 1e5); m.pacified = S.GT + 1e4; const r = addr('rat', 6, 1, 1); P.sel = r; P.sw.ready = true; P.movedAt = -99; P.stam = 100;
    S.setRng(() => .01); const fired = S.swingAt(P, r); const bowCond = bow.cond;
    S.damagePlayer(1e6, m, 'phys'); const ghost = !!P.ghost, sk0 = skills(), d0 = drill();
    for (let i = 0; i < 22; i++) S.update(.05); S.setRng(null);
    out.archerDies = { fired, ghost, ratAlive: !r.dead && r.hp === 1, bowUntouched: bow.cond === bowCond, noGain: JSON.stringify(skills()) === JSON.stringify(sk0), drill: drill() - d0, shotsLeft: P.shots || 0 };
    rid(m); rid(r); }

  return out;
})()
