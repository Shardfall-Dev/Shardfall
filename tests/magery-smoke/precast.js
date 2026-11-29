(async () => {
  // v0.60 classic precasting: a prepared spell stays held about 30 s; the weapon keeps swinging on its own timer while it is held;
  // a blow, a step or a weapon hit leaves it alone; it releases at once (no second cast delay) right after a swing lands;
  // Esc lets only the spell go (the armed attack keeps swinging); unreleased it fades at 30 s.
  const S = window.__SF, P = S.P, SF = S.SF, MG = SF.MAGERY; const out = {};
  const step = (sec, each) => { for (let i = 0; i < Math.round(sec / .05); i++) { S.update(.05); if (each) each(); } };
  for (let k = 0; k < 400; k++) { const x = 120 + (k % 20) * 2, y = 280 + Math.floor(k / 20) * 2; if (!S.BLK[S.tAt(Math.floor(x), Math.floor(y))] && !S.protAt(x, y)) { P.x = x + .5; P.y = y + .5; break; } }
  for (const e of S.ents.slice()) if (e.kind === 'mon') { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); }
  for (const sp of S.SPAWNS || []) sp.next = 1e9;
  const d = S.MON.boar; d.dmg = [0, 0]; d.aggro = 0;
  const boar = { kind: 'mon', type: 'boar', name: d.n, x: P.x + 1, y: P.y, hp: 1e6, max: 1e6, state: 'idle', home: { x: P.x + 1, y: P.y }, sect: 0, ward: 0, id: 93001, speed: 0, rooted: 1e9 }; S.ents.push(boar);
  const sword = SF.newItem('sword', 1, { cond: 100, maxc: 100, omax: 100 }); SF.addItem(P.pack, sword); S.ACT.equip({ u: sword.uid });
  P.base.str = P.str = 60; P.base.dex = P.dex = 60; P.stam = 60; P.skills.magery.v = 1000; P.skills.evaluatingintelligence.v = 1000; P.base.int = P.int = 100;
  S.setRng(() => .3);   // Weapon System V1.1: swings cost stamina and stamina sets the interval, so watch() keeps stamina full to isolate the timer
  const swings = []; let lastT = P.sw.t; const watch = () => { P.stam = 60; if (P.sw.t !== lastT) { lastT = P.sw.t; swings.push(Math.round(S.GT * 100) / 100); } };
  P.sel = boar; P.armed = true;

  // precast while armed: no swing during preparation (hands busy), then held
  P.mana = 100; P.spellReadyAt = 0; S.castSlot('magery.05'); const prepT = P.prep.t1 - S.GT;
  step(prepT + .06, watch); out.swingsDuringPrep = swings.filter(t => t < S.GT - .06).length; out.held = P.held && P.held.sp.id;
  out.holdFor = Math.round((P.held.until - P.held.t0) * 10) / 10;
  // ten seconds of melee with the spell held: the weapon swings on its own timer
  swings.length = 0; const t0 = S.GT; step(10, watch);
  const gaps = swings.slice(1).map((t, i) => Math.round((t - swings[i]) * 100) / 100);
  out.swingsWhileHeld = swings.length >= 3; out.steadyTimer = gaps.length > 1 && Math.max(...gaps) - Math.min(...gaps) < .11;
  out.stillHeldAt10 = !!P.held; out.armedStill = P.armed;
  // a blow and a short walk do not break a held spell (only a preparation can be interrupted)
  S.damagePlayer(2, boar, 'phys'); P.x += .3; step(.2, watch); P.x -= .3; step(.1, watch); out.heldAfterBlow = !!P.held;
  // the combo: wait for the next swing, then release the held spell immediately at the same target
  const n0 = swings.length; let i = 0; while (swings.length === n0 && i++ < 200) step(.05, watch);
  const swingAt = S.GT, hp0 = boar.hp; const rel = S.releaseHeld(boar); out.comboRelease = rel === true && !P.held; out.releaseDelay = Math.round((S.GT - swingAt) * 100) / 100;
  step(3.4, watch); out.spellLanded = hp0 - boar.hp > 0;
  // the swing timer does not care about the release: the next swing comes on schedule
  const after = swings.filter(t => t > swingAt + .001); out.nextSwingOnSchedule = after.length > 0 && Math.abs((after[0] - swingAt) - (gaps[0] || 0)) < .11;

  // Esc lets only the spell go; the attack stays armed on the same target
  step(.5); P.mana = 100; S.castSlot('magery.05'); step(P.prep.t1 - S.GT + .06); out.held2 = !!P.held;
  const r = S.escapeWorld(); out.esc = { r, heldGone: !P.held, armed: P.armed, sel: P.sel === boar };

  // unreleased it fades after 30 s, not before
  step(.5); P.mana = 100; S.castSlot('magery.05'); step(P.prep.t1 - S.GT + .06); step(29); out.heldAt29 = !!P.held; step(1.2); out.fadedAt30 = !P.held && S.LOG.slice(-12).some(l => /fades unreleased/.test(l.t));
  S.setRng(null); return out;
})()
