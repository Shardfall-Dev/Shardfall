// SF-QA-008: the cinder flask is committed on release. No item, ghost, gap, cooldown or range means no explosion, no cooldown, no gap.
(async () => {
  S.MON.boar.dmg = [0, 0]; S.MON.boar.aggro = 0; S.MON.boar.speed = 0;
  const mon = add('boar', 3, 0, 100000); mon.home = { x: mon.x, y: mon.y };
  const flasks = () => SF.count(P.pack, 'cinder'); const setFlasks = n => { while (flasks()) SF.removeQty(P.pack, 'cinder', flasks()); if (n) give('cinder', n); };
  let seen = 0; const run = sec => { for (let i = 0; i < Math.round(sec / .05); i++) { S.update(.05); seen = Math.max(seen, S.FX.filter(f => f.k === 'boom').length); } };   // explosions seen at once
  const start = n => { S.ACT.cancel(); setFlasks(n); P.cd = {}; P.consumeGap = 0; P.ghost = false; P.hp = SF.maxHp(P); mon.hp = mon.max = 100000; S.FX.length = 0; S.EFX.length = 0; seen = 0; run(2); seen = 0; S.ACT.useitem({ id: 'cinder' }); return S.AIM; };
  const hurt = () => Math.round(100000 - mon.hp) > 0; const pt = () => ({ x: mon.x, y: mon.y });
  // valid throw: one flask spent, cooldown and gap set, exactly one explosion that hurts
  let a = start(3); out.valid = { aimed: !!a }; a.fn(pt()); const t = S.GT; run(2);
  Object.assign(out.valid, { flasks: flasks(), booms: seen, hurt: hurt(), cdSet: P.cd.flask > t, gapSet: P.consumeGap > t, aimCleared: !S.AIM });
  // item gone while aiming (dropped, banked or sold): nothing happens, no cooldown, no gap
  a = start(1); setFlasks(0); a.fn(pt()); run(2); out.noItem = { flasks: flasks(), booms: seen, hurt: hurt(), cd: P.cd.flask || 0, gap: P.consumeGap, aimCleared: !S.AIM };
  // flask cooldown set while aiming
  a = start(2); P.cd.flask = S.GT + 30; a.fn(pt()); run(2); out.cooldown = { flasks: flasks(), booms: seen, hurt: hurt() };
  // drank another potion while aiming: the global gap blocks the flask
  a = start(2); P.consumeGap = S.GT + 5; a.fn(pt()); run(2); out.gap = { flasks: flasks(), booms: seen, hurt: hurt() };
  // died while aiming (ghost)
  a = start(2); P.ghost = true; a.fn(pt()); run(2); P.ghost = false; out.ghost = { flasks: flasks(), booms: seen, hurt: hurt(), aimCleared: !S.AIM };
  // out of range: refused, the aim stays so the player can tap again, nothing spent
  a = start(2); a.fn({ x: P.x + 20, y: P.y }); out.range = { flasks: flasks(), booms: seen, stillAiming: !!S.AIM };
  // cancel: nothing spent
  a = start(2); S.ACT.cancel(); out.cancel = { aimCleared: !S.AIM, flasks: flasks() };
  // two taps on the aim: the first release clears it, so only one flask goes
  a = start(3); S.AIM.fn(pt()); if (S.AIM) S.AIM.fn(pt()); run(2); out.twice = { flasks: flasks(), booms: seen };
  // an already thrown flask still explodes when the pack is emptied afterwards
  a = start(1); a.fn(pt()); setFlasks(0); run(2); out.inFlight = { booms: seen, hurt: hurt() };
  setFlasks(0); S.setRng(null); return out;
})()
