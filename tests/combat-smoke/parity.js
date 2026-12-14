(async () => {
  // SF-QA-031: the live blow (applyBlow) and the balance simulator (SF.PROC.duel) follow one contract, checked on matched scenarios:
  //  - a loaded blade poisons only through a wound: a blow parried or absorbed to 0 spends no charge and poisons nobody
  //  - a riposte answers the blow it parried: it lands after that blow, and only from a defender still standing
  //  - poison from repeated hits does not restart its clock: an equal tier keeps the running poison, so it ticks every SF.POISON_GAP s
  // Riposte rolls are forced (parryProcChance = 1) on both sides so the scenarios do not depend on a proc seed.
  const PR = SF.PROC, W = SF.WEAPONS, ppc = PR.parryProcChance;
  const dummyW = { id: 'natural', dmg: [0, 0], int: 9, inn: {}, types: SF.parseTypes('C10'), reach: 1.5, stam: 0 };
  const simFoe = o => Object.assign({ w: dummyW, skill: 0, def: 0, hp: 1e6, armorAR: 0, human: false }, o);
  const boar = (hp) => { const m = add('boar', 1, 0, hp); m.pacified = S.GT + 1e4; return m; };

  // 1. a loaded dagger whose blow is absorbed to 0 (a boar in AR 1000), then a blow that wounds (the same boar at AR 0)
  //    Balance v2 lets a player's blade always pass part of its blow past armour (SF.weaponGap); it is switched off here so a blow can still be absorbed to 0.
  const gap0 = SF.weaponGap; SF.weaponGap = () => 0;
  { const it = equip('dagger'); it.venom = { tier: 3, charges: 5 }; const m = boar(1e5), d = S.MON.boar; S.fighter(m); const ar0 = d._t2a.ar;
    S.setRng(() => .01); d._t2a.ar = 1000; const hp0 = m.hp; const r0 = S.applyBlow(S.fighter(P), m);
    const live0 = { final: r0 && r0.final, hpLost: hp0 - m.hp, charges: it.venom && it.venom.charges, poisoned: !!m.poison };
    d._t2a.ar = 0; const r1 = S.applyBlow(S.fighter(P), m);
    const live1 = { wounded: !!(r1 && r1.final > 0), charges: it.venom && it.venom.charges, tier: m.poison && m.poison.tier };
    d._t2a.ar = ar0; S.setRng(null); m.gone = true; S.ents.splice(S.ents.indexOf(m), 1);
    // the simulator, same blade: 4 s of blows all absorbed by armour (a poison would have ticked by then), then one blow that wounds
    const sim0 = PR.duel({ w: W.dagger, hp: 1e6 }, simFoe({ armorAR: 1000 }), { rng: () => .01, maxT: 4, venom: 3 });
    const sim1 = PR.duel({ w: W.dagger, hp: 1e6 }, simFoe({}), { rng: () => .01, maxT: .05, venom: 3 });
    out.venomAbsorbed = { live: live0, sim: { hpLost: sim0.dmg.A, swings: sim0.swings.A, poisonDmg: sim0.poisonDmg || 0 } };
    out.venomWound = { live: live1, simDamage: sim1.dmg.A > 0 };
    out.venomStart = W.dagger.poison; }
  SF.weaponGap = gap0;

  // 2. a parried blow the defender survives: it lands first, then the riposte answers it (live: Wren swings at a riposting player)
  PR.parryProcChance = () => 1;
  try {
    equip('sword'); S.skipGT(PR.SWAP_LOCK + .1); wren.x = P.x + 1; wren.y = P.y; wren.order = 'wait'; wren.home = { x: wren.x, y: wren.y }; wren.ghost = false; wren.max = 1e6; wren.hp = 1e6; P.equip.shield = SF.newItem('buckler', 1, { cond: 100, maxc: 100, omax: 100 }); P.skills.parrying.v = 1000;
    P.hp = SF.maxHp(P); const hp0 = P.hp, whp0 = wren.hp;
    S.setRng(() => 0); const r = S.applyBlow(S.fighter(wren), P); S.setRng(null);
    out.riposteAfter = { parried: !!(r && r.parried), playerHurt: P.hp < hp0, wrenHurt: wren.hp < whp0 };
    const simR = PR.duel({ w: W.sword, hp: 1e6, armorAR: 0 }, { w: W.sword, hp: 1e6, parry: 100, shieldAR: 1, armorAR: 0 }, { rng: () => 0, maxT: .05 });
    out.riposteAfterSim = { ripostes: simR.ripostes.B, hurtA: simR.dmg.B > 0, hurtB: simR.dmg.A > 0 };
  } finally { PR.parryProcChance = ppc; P.equip.shield = null; }

  // 3. a loaded dagger landing every 1.7 s for 8 s: live and simulated poison both tick every SF.POISON_GAP s (an equal tier does not restart it)
  { P.hp = SF.maxHp(P); const it = equip('dagger'); it.venom = { tier: 1, charges: 50 }; const m = boar(1e5); S.MON.boar.dmg = [0, 0];
    S.setRng(() => .01); let ticks = 0;
    for (let k = 0; k < 160; k++) { if (k % 34 === 0) S.applyBlow(S.fighter(P), m); const h = m.hp, p0 = m.poison && m.poison.ticks; S.update(.05); if (m.hp < h && p0 && (!m.poison || m.poison.ticks < p0)) ticks++; }
    S.setRng(null);
    const sim = PR.duel({ w: Object.assign({}, W.dagger, { proc: null }), hp: 1e6 }, simFoe({}), { rng: () => .01, maxT: 8, venom: 1 });
    out.poisonClock = { liveTicks: ticks, simTicks: Math.round((sim.poisonDmg || 0) / SF.POISON[1]), simSwings: sim.swings.A, charges: it.venom && it.venom.charges }; m.gone = true; S.ents.splice(S.ents.indexOf(m), 1); }

  // 4. a parried blow that kills the riposting defender: the defender falls, the attacker takes nothing, no riposte is armed
  PR.parryProcChance = () => 1;
  try {
    equip('sword'); S.skipGT(PR.SWAP_LOCK + .1); P.hp = 1; wren.x = P.x + 1; wren.y = P.y; wren.order = 'wait'; wren.home = { x: wren.x, y: wren.y }; wren.max = 1e6; wren.hp = 1; wren.ghost = false; wren.procCd = null;
    S.setRng(() => 0); const r = S.applyBlow(S.fighter(P), wren); S.setRng(null);
    out.lethalPrimary = { parried: !!(r && r.parried), defenderDown: !(wren.hp > 0) || !!wren.ghost || !!wren.down, attackerHp: P.hp, riposteArmed: !!(wren.procCd && wren.procCd.riposte) };
    const simL = PR.duel({ w: W.sword, hp: 1, armorAR: 0 }, { w: W.sword, hp: 1, parry: 100, shieldAR: 1, armorAR: 0 }, { rng: () => 0, maxT: .05 });
    out.lethalPrimarySim = { winner: simL.winner, ripostes: simL.ripostes.B, dmgB: simL.dmg.B };
  } finally { PR.parryProcChance = ppc; }

  return out;
})()
