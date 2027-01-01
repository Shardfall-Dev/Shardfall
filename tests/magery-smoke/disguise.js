// SBX-6 disguise kits, offline (src/disguise.js, src/disguise-ui.js): the tailor stocks the kit; a use shows another name and face;
// a townsperson who saw a crime knows only the face it saw; the disguise wears off, and slips on a guard's blow and on attacking a
// person; a criminal cannot put one on.
(() => {
  const S = window.__SF, P = S.P, SF = S.SF, out = {};
  out.tailorStock = S.SHOPS.tailor.includes('disguise_kit');
  const kit = SF.newItem('disguise_kit', 1); SF.addItem(P.pack, kit);
  S.disguiseWear(kit.uid); const d = P.mg && P.mg.disguise;
  out.worn = !!(d && d.kit); out.kitName = !!d && SF.DISGUISE.isKitName(d.name); out.overhead = !!d && S.npName(P) === d.name; out.ownKept = P.name === 'Tess';
  out.newFace = !!d && S.disguiseShownLook().hairColor !== P.look.hairColor; out.uses = kit.uses; out.kitLabel = SF.itemName(kit);
  /* a witness remembers the face it saw */
  const n = S.LIFE.npcs.find(x => x.life && S.npcUp(x)); S.lawWitness(P, n, 'theft');
  out.knownInDisguise = S.lawRefuses(n);
  S.disguiseEnd('off'); out.off = !P.mg.disguise; out.unknownBarefaced = !S.lawRefuses(n);
  /* the same dice twice: the new face still gets another name (the witness knew you again 1 time in 576) */
  { const rnd = Math.random, seq = () => { let i = 0; return () => [.3, .6, .1, .8, .45, .2, .7, .9, .05, .55][i++ % 10]; };
    try { Math.random = seq(); S.disguiseWear(kit.uid); const a = P.mg.disguise.name; S.lawWitness(P, n, 'theft'); Math.random = seq(); S.disguiseWear(kit.uid); out.newName = P.mg.disguise.name !== a; kit.uses += 1; } finally { Math.random = rnd; } }
  out.unknownNewFace = !S.lawRefuses(n);
  /* it wears off */
  P.mg.disguise.until = S.GT + .01; for (let i = 0; i < 4; i++) S.update(.05); out.woreOff = !P.mg.disguise;
  /* a guard's blow tears it off */
  S.disguiseWear(kit.uid); S.damagePlayer(1, { role: 'guard', name: 'Guard', x: P.x, y: P.y }); out.guardTore = !P.mg.disguise;
  S.skipGT(11);
  /* attacking a person: it slips, the crime is yours, and a criminal cannot put one on */
  S.disguiseWear(kit.uid); out.wornAgain = !!(P.mg.disguise && P.mg.disguise.kit); S.lawAggress(P, n); out.slipped = !P.mg.disguise;
  out.criminal = S.notoOf(P) === 'criminal'; S.skipGT(11); S.disguiseWear(kit.uid); out.criminalRefused = !P.mg.disguise; out.usesLeft = SF.DISGUISE.uses(kit);
  return out;
})();
