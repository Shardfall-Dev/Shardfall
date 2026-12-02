(async () => {
  // Boss wards and boss damage: a boss's ward takes at most half of each blow, so an ordinary fighter always gets damage through,
  // it re-forms only wardEvery seconds after it breaks, and the two old bosses hit like bosses.
  const GT = () => S.GT, bk = S.MON.bellkeeper;
  // 1. one blow into a full boss ward: half is absorbed, half lands
  let m = add('bellkeeper', 2, 0); m.ward = bk.ward; S.damageMon(m, 20, 'phys', P);
  out.share = { share: SF.BOSS_WARD_SHARE, ward: m.ward, hpLost: bk.hp - m.hp };
  S.damageMon(m, 7, 'phys', P); out.oddBlow = { ward: m.ward, hpLost: bk.hp - m.hp };   // 7: the ward takes 4, 3 land
  // 2. an ordinary creature's ward still soaks the whole blow (the bell sentinel is not a boss)
  const s = add('sentinel', -3, 0); s.ward = 20; S.damageMon(s, 15, 'phys', P); out.sentinel = { ward: s.ward, hpLost: S.MON.sentinel.hp - s.hp };
  s.gone = true; S.ents.splice(S.ents.indexOf(s), 1);
  // 3. breaking the ward starts the wait; it is not renewed while it still stands
  m.ward = 5; const t0 = GT(); S.damageMon(m, 30, 'phys', P); out.broken = { ward: m.ward, wait: Math.round((m.wardAt - t0) * 10) / 10 };
  m.gone = true; S.ents.splice(S.ents.indexOf(m), 1);
  // 4. a fight against each boss, for a new swordsman (Str 55, Swordsmanship 50, Tactics 20) and a seasoned one (Str 80, Swordsmanship 90,
  //    Tactics 90, Anatomy 60), both unarmoured. The fighter steps in to sword reach the way a player walks up (a boss with a long reach
  //    otherwise strikes from outside it), and the blows taken are counted from the game's own ActorDamaged events.
  equip('sword');
  const fight = (type, [str, dex, sw, ta, an], ticks) => {
    Object.assign(P.base, { str, dex }); P.str = str; P.dex = dex; P.skills.swordsmanship.v = sw; P.skills.tactics.v = ta; P.skills.anatomy.v = an;
    const d = S.MON[type], b = add(type, 2, 0); b.ward = 0; S.setRng(lcg(7)); if (!P.war) S.toggleWar(); P.sel = b; P.armed = true;
    const reach = S.W.reach, me = P.actorId || 'player'; let taken = 0, humOnFull = 0, hums = 0, lastWardAt = b.wardAt || 0;
    const off = S.WS.bus.on('ActorDamaged', e => { if (e.actor === me) taken += e.amount; });
    for (let i = 0; i < ticks; i++) {
      const w0 = b.ward; P.hp = SF.maxHp(P); P.stam = SF.maxStam(P); P.ghost = false;
      const dd = Math.hypot(b.x - P.x, b.y - P.y); if (dd > reach * .8) { const k = (dd - reach * .6) / dd; P.x += (b.x - P.x) * k; P.y += (b.y - P.y) * k; }
      if (!P.armed || P.sel !== b) { if (!P.war) S.toggleWar(); P.sel = b; P.armed = true; }
      S.update(.05);
      if ((b.wardAt || 0) !== lastWardAt) { if (b.ward === d.ward && b.ward > w0) { hums++; if (w0 > 0) humOnFull++; } lastWardAt = b.wardAt; }
      if (!(b.hp > 0)) break;
    }
    off(); const res = { dealt: b.max - Math.max(0, b.hp), taken, hums, humOnFull };
    S.setRng(null); b.gone = true; const k = S.ents.indexOf(b); if (k >= 0) S.ents.splice(k, 1); P.sel = null; P.armed = false; return res;
  };
  const NEW = [55, 45, 500, 200, 0], VET = [80, 60, 900, 900, 600]; out.raw = {};
  const verdict = type => { const n = fight(type, NEW, 1200), v = fight(type, VET, 2400); /* one minute for the new fighter, two for the seasoned one (a steadier average) */ out.raw[type] = { new: n, seasoned: v };
    return { newFighterGetsThrough: n.dealt > 0, seasonedDealsReal: v.dealt >= 80, bossIsAThreat: v.taken >= 160, wardNeverRenewedWhileUp: n.humOnFull + v.humOnFull === 0 }; };
  // the Hollow Mother is the tier-4 Hollowdeep boss: a new fighter does only a few points a minute to it, so run.py checks it for the seasoned one only
  out.bellkeeper = verdict('bellkeeper'); out.lichLord = verdict('lich_lord'); out.hollowMother = verdict('hollow_mother');
  out.bellHums = out.raw.bellkeeper.new.hums >= 1;
  P.hp = SF.maxHp(P); return out;
})()
