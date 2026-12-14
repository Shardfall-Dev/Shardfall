(async () => {
  // QA III #506 QA-027, offline twin of tests/server/unit/qa506-ward-procs.test.ts: a creature's blow at a player under Rebounding
  // Armor, for every weapon whose proc fires on a hit. applyBlow rolls the proc (arming its cooldown) before meleeWard; a blow the ward
  // soaks whole returns { warded } with no damage and no proc effect, and the cooldown stays spent. A blow that gets through carries it.
  // The proc is forced (SF.PROC.chance = 1) so the scenario does not depend on the proc stream.
  const PR = SF.PROC, chance = PR.chance; PR.chance = () => 1;
  const ids = Object.keys(SF.WEAPONS).filter(k => { const d = SF.WEAPONS[k].proc && PR.DEFS[SF.WEAPONS[k].proc]; return d && d.event === 'hit'; });
  const liz = add('lizardman', 1, 0, 1e6); liz.pacified = S.GT + 1e4;
  const bad = []; let n = 0;
  try {
    S.setRng(() => 0);
    for (const id of ids) {
      const cw = SF.WEAPONS[id], def = PR.DEFS[cw.proc]; n++;
      P.mana = SF.maxMana(P); P.hp = SF.maxHp(P); P.rooted = 0; P.ccr = {}; liz.procCd = PR.newCd();
      P.mg = Object.assign(P.mg || {}, { reactive: { pool: 1e6, until: S.GT + 60 } });
      const A = S.fighter(liz); A.cw = cw; const hp0 = P.hp;
      const r = S.applyBlow(A, P);
      if (!(r && r.warded && r.final === 0 && P.hp === hp0)) bad.push(id + ': not soaked whole');
      if (!near(liz.procCd[def.id] - S.GT, def.icd, .001)) bad.push(id + ': cooldown ' + (liz.procCd[def.id] - S.GT) + ' not ' + def.icd);
      if (def.id === 'paralyzing' && P.rooted > S.GT) bad.push(id + ': held through a whole soak');
      // one point of ward left: the blow gets through and its proc is applied
      liz.procCd = PR.newCd(); P.ccr = {}; P.mg.reactive = { pool: 1, until: S.GT + 60 };
      const r2 = S.applyBlow(S.fighter(liz) && Object.assign(S.fighter(liz), { cw }), P);
      if (!(r2 && !r2.warded && r2.proc === def.id)) bad.push(id + ': partial soak lost its proc');
      if (P.mg.reactive) bad.push(id + ': spent ward kept');
      if (def.id === 'paralyzing' && !(P.rooted > S.GT)) bad.push(id + ': not held after a partial soak');
    }
  } finally { PR.chance = chance; S.setRng(null); liz.gone = true; S.ents.splice(S.ents.indexOf(liz), 1); P.rooted = 0; if (P.mg) P.mg.reactive = null; }
  out.wardProcs = { weapons: n >= 40, bad };
  return out;
})()
