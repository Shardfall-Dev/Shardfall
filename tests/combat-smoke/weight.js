(async () => {
  // the weight of a fight (src/fightfeel.js) is drawing only: its hooks and a drawn frame take no random number and change nothing on
  // an actor but its own drawing notes (_fl…), and nobody is ever drawn further than FEEL.MAX px from their feet
  const F = S.FEEL, rnd = lcg(77); let draws = 0; S.setRng(() => { draws++; return rnd(); });
  const bare = e => JSON.stringify(Object.keys(e).filter(k => !/^_/.test(k) && typeof e[k] !== 'object' && typeof e[k] !== 'function').sort().map(k => [k, e[k]]));
  P.hp = SF.maxHp(P); P.stam = 100; P.sw.ready = true; const m = add('orc', 1.2, 0, 400), b = add('boar', -1.2, .3, 400); let far = 0, moved = 0, flash = 0;
  for (let i = 0; i < 240; i++) {
    if (i % 30 === 0) { P.sw.ready = true; S.swingAt(P, i % 60 ? m : b); } S.update(1 / 30);
    const d0 = draws, s0 = bare(P) + bare(m) + bare(b); S.render(); if (draws !== d0) out.renderDrew = (out.renderDrew || 0) + 1; if (bare(P) + bare(m) + bare(b) !== s0) out.renderChanged = (out.renderChanged || 0) + 1;
    for (const e of [P, m, b]) { const o = F.pose(e); if (o) { moved++; far = Math.max(far, Math.abs(o.dx), Math.abs(o.dy)); if (o.flash > 0) flash++; } }
  }
  out.movedOn = moved > 20; out.flashOn = flash > 0; out.withinMax = far > 0 && far <= F.MAX; out.blows = F.S.n.blow >= 2 && F.S.n.swing >= 2;
  // every hook, called by hand: no random number, nothing changed but the drawing notes
  const d1 = draws, s1 = bare(P) + bare(m) + bare(b);
  F.swing(P, m, 'Hammer'); F.blow(m, P, 'phys', { w: { fam: 'Hammer' } }, false); F.blow(P, m, 'phys', { blocked: true }, false); F.blow(b, P, 'spell', null, true); F.miss(m, P); F.release(P, m.x, m.y); F.boom(m, 4); F.cam(); F.pose(P); F.pose(m);
  out.hooksPure = draws === d1 && bare(P) + bare(m) + bare(b) === s1; S.setRng(null);
  // switched off, nothing moves
  F.off = true; out.offStill = !F.pose(P) && !F.pose(m) && !F.cam(); F.off = false;
  // a struck person keeps their feet by their shadow: a knock of 1 to 5 px
  P._fl = null; F.blow(P, m, 'phys', { w: { fam: 'Hammer' } }, false); const pp = F.pose(P); out.personKnock = !!pp && Math.hypot(pp.dx, pp.dy) <= 5.7 && Math.hypot(pp.dx, pp.dy) >= 1;
  // Reduced effects: no flash and no camera kick, the small body moves stay
  S.SETTINGS.fx = 'reduced'; F.S.cam.t0 = -9; P._fl = null; F.blow(P, m, 'phys', { w: { fam: 'Hammer' } }, false); const pr = F.pose(P); out.reduced = { moves: !!pr && (pr.dx !== 0 || pr.dy !== 0), flash: pr ? pr.flash : 0, cam: F.cam() }; S.SETTINGS.fx = 'full';
  // the camera: a blow on you kicks it by a few pixels, and it is back within half a second
  F.S.cam.t0 = -9; P._fl = null; F.blow(P, m, 'phys', { w: { fam: 'Hammer' } }, false); S.update(1 / 30); const k = F.cam(); out.camKicks = !!k && Math.abs(k[0]) + Math.abs(k[1]) > 0 && Math.abs(k[0]) <= 7 && Math.abs(k[1]) <= 7; step(.5); out.camBack = F.cam();
  return out;
})()
