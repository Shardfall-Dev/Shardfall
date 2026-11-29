(async () => {
  // v0.56 war mode: the classic combat stance. Peace mode never swings; war mode raises the weapon and engages.
  S.MON.boar.dmg = [0, 0]; S.MON.boar.aggro = 0; S.MON.boar.speed = 0; P.stam = 100;
  const m = add('boar', 1, 0, 100000); equip('sword'); P.sw.ready = true; step(.1);
  const tap = e => { S.update(.05); const xy = S.screenOf(e); S.tapWorld(xy.x, xy.y - 18); };
  const swingsIn = sec => { const n0 = P.sw.t; let n = 0, last = P.sw.t; for (let i = 0; i < Math.round(sec / .05); i++) { S.update(.05); P.stam = 100; if (P.sw.t !== last) { n++; last = P.sw.t; } } return n; };
  out.start = { war: !!P.war, clip: S.playerClip()[0] };
  // peace: tap, tap again: selected, never attacked
  tap(m); tap(m); out.peaceTaps = { selected: P.sel === m, armed: !!P.armed, war: !!P.war, swings: swingsIn(3), hp: m.hp === 100000 };
  // Tab: war mode, the stance clip, weapon up; nothing swings until a target is engaged
  key('Tab', true); key('Tab', false); out.tab = { war: !!P.war, clip: S.playerClip()[0], armed: !!P.armed, chip: document.getElementById('chips').textContent.includes('war mode'), button: document.getElementById('b-war').textContent };
  P.sel = null; tap(m); const firstSel = P.sel === m && !P.armed; tap(m); out.warTaps = { firstSelects: firstSel, secondArms: !!P.armed && P.sel === m, swings: swingsIn(5) > 0 };
  // back to peace: the attack ends, the weapon goes down, no more swings
  S.toggleWar(); out.peace = { war: !!P.war, armed: !!P.armed, clip: S.playerClip()[0], swings: swingsIn(4) };
  // Attack (Space) from peace takes the stance first, then engages
  P.sel = m; key(' ', true); key(' ', false); out.attackFromPeace = { war: !!P.war, armed: !!P.armed };
  S.ACT.cancel(); S.setWar(false, 'quiet');
  // war mode with no target: a creature that strikes you becomes your target (auto-defend); in peace it does not
  const r = add('rat', -1, 0, 100000); r.state = 'chase'; r.target = P; P.sel = null; S.setWar(true, 'quiet'); P.hp = SF.maxHp(P);
  S.damagePlayer(3, r, 'phys'); out.autoDefend = { armed: !!P.armed, onRat: P.sel === r };   // the blow goes through the one player-damage path
  S.ACT.cancel(); S.damagePlayer(3, r, 'phys'); out.calledOff = { armed: !!P.armed, war: !!P.war };   // you called it off: its next blow does not re-arm you
  S.setWar(false, 'quiet'); P.sel = null; P.hp = SF.maxHp(P); S.damagePlayer(3, r, 'phys'); out.peaceDefend = { armed: !!P.armed }; P.hp = SF.maxHp(P);
  // a ghost cannot take the stance; the flag never goes into the save
  out.saveHasWar = Object.keys(S.saveData().char || {}).some(k => /^war/i.test(k));
  // the stance clip falls back when the art has none for a family
  out.stanceFallback = [S.stanceClip('Sword'), S.stanceClip('NoSuchFamily')];
  return out;
})()
