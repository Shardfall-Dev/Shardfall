// In-page Bestiary 2.0 batch 1 checks against the built game (evaluated by run.py after a character is created).
(async () => {
  const S = window.__SF, P = S.P, out = { defs: {}, art: {}, spawners: {}, fights: {}, casts: {}, passive: {}, tame: {}, kills: {} };
  const ids = Object.keys(S.B2);
  const step = (sec, keep) => { for (let i = 0; i < Math.round(sec / .02); i++) { S.update(.02); if (keep) keep(); } };
  // 1) definitions: derived once, doubled once, profiles, sounds, classes
  for (const id of ids) {
    const d = S.MON[id], b = S.MON[S.B2[id].base], e = S.ECO[id];
    out.defs[id] = { has: !!d, x2: d && d._x2, dmg: d && d.dmg, hp: d && d.hp, atk: d && d.atk, base: S.B2[id].base, baseHp: b.hp, eco: !!e, temper: e && e.temper, f: e && e.f,
      boss: !!(d && d.boss) || !!(e && e.boss), cre: S.CRE[id] || null, cls: S.SPECIES_CLASS[id] || null, tame: S.SKD.TAME_MIN[id] ?? null, diet: S.SKD.DIET[id] || null,
      ranged2: d && d.ranged2 ? { dmg: d.ranged2.dmg, magic: d.ranged2.magic } : null, loot: d && Object.keys(d.loot || {}), lootOk: d && Object.keys(d.loot || {}).every(k => k === 'gold' || !!S.SF.ITEMS[k]),
      skinOk: d && Object.keys(d.skin || {}).every(k => !!S.SF.ITEMS[k]), rareOk: d && (d.rare || []).every(([k]) => !!S.SF.ITEMS[k]) };
  }
  out.log = S.B2_LOG;
  // 2) art: a variant of a Ludo creature shares its base's sheet through BALIAS and is painted with its own colour (drawn through the game's own
  //    drawBestiary and compared with the base); a variant of an older sheet gets a recoloured copy; procedural variants draw
  const wait = async (f, n = 200) => { for (let i = 0; i < n && !f(); i++) await new Promise(r => setTimeout(r, 50)); return f(); };
  const draw = (type, vari) => { const c = document.createElement('canvas'); c.width = 200; c.height = 200; const g = c.getContext('2d', { willReadFrequently: true });
    const e = { type, sect: 0, speed: 0, id: 1, vari, state: 'idle', kind: 'mon' }; const ok = S.drawBestiary(g, e, 100, 150); return ok ? g.getImageData(0, 0, 200, 200).data : null; };
  for (const id of ids) { const d = S.MON[id]; if (S.BALIAS[id] || d.art === id) S.bsLoad(id); else if (d.tint && !S.BSI[d.art]) S.bsLoad(d.art); }
  // up to 20 s (was 4 s): on a busy CI runner the tinted sheets sometimes took longer, and then every recoloured creature failed at once
  await wait(() => !ids.some(id => S.MON[id].tint && !S.BALIAS[id] && !S.BSI[id] && !S.MSI[id]), 400);
  for (const id of ids) {
    const d = S.MON[id];
    if (d.art === id) {   // own sheet from the pack
      const ready = await wait(() => S.BSR[id], 300); const D = ready ? draw(id) : null; let solid = 0; for (let k = 3; D && k < D.length; k += 4) if (D[k] > 200) solid++;
      out.art[id] = { kind: 'own', loaded: !!ready, solid, variants: S.BMOB[id] && S.BMOB[id].variants ? S.BMOB[id].variants.length : 0, layout: !!(S.BMOB[id] && S.BMOB[id].layout) }; continue; }
    if (S.BALIAS[id]) {
      const base = S.BALIAS[id]; S.bsLoad(base); S.bsLoad(id);
      const ready = await wait(() => S.BSR[id] && S.BSR[base] && S.BSM[base] && S.BSM[id], 300);
      if (!ready) { out.art[id] = { kind: 'alias', loaded: false, base }; continue; }
      const A = draw(base, 0), B = draw(id), mean = D => { let r = 0, g = 0, b = 0, n = 0; for (let k = 0; D && k < D.length; k += 4) if (D[k + 3] > 200) { r += D[k]; g += D[k + 1]; b += D[k + 2]; n++; } return n ? [r / n, g / n, b / n, n] : [0, 0, 0, 0]; };
      const ma = mean(A), mb = mean(B);
      out.art[id] = { kind: 'alias', loaded: true, base, paint: d.paint || null, solid: mb[3], shift: Math.round(Math.abs(ma[0] - mb[0]) + Math.abs(ma[1] - mb[1]) + Math.abs(ma[2] - mb[2])), scale: d.artScale || 1 };
      continue; }
    const im = S.BSI[id] || S.MSI[id], base = S.BSI[d.art] || S.MSI[d.art];
    if (!d.tint) { const s = S.beastSprite({ type: id, sect: 0, speed: 0, state: 'idle' }); out.art[id] = { kind: 'procedural', w: s.width, h: s.height }; continue; }
    if (!im || !base) { out.art[id] = { kind: 'sheet', loaded: false }; continue; }
    const w = base.naturalWidth || base.width, h = base.naturalHeight || base.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(base, 0, 0); const A = g.getImageData(0, 0, w, h).data; g.clearRect(0, 0, w, h); g.drawImage(im, 0, 0); const B = g.getImageData(0, 0, w, h).data;
    let alphaSame = true, changed = 0; for (let k = 0; k < A.length; k += 4) { if (A[k + 3] !== B[k + 3]) alphaSame = false; if (A[k] !== B[k] || A[k + 1] !== B[k + 1] || A[k + 2] !== B[k + 2]) changed++; }
    out.art[id] = { kind: 'sheet', loaded: true, w: im.width, h: im.height, bw: w, bh: h, alphaSame, changed, rows: !!S.BSR[id] };
  }
  // 3) spawners: every new creature has somewhere to live
  for (const s of S.SPAWNS) if (S.B2[s.type] || s.b2) { const o = out.spawners[s.type] || (out.spawners[s.type] = { n: 0, regions: [], camp: 0, wild: 0 }); o.n++; if (o.regions.length < 4) o.regions.push(s.region); if (s.camp) o.camp++; if (s.eco) o.wild++; }
  out.wildKinds = {}; for (const r of S.ECOS.regions.values()) if (r.id.startsWith('wild:')) out.wildKinds[r.kind] = (out.wildKinds[r.kind] || 0) + 1;
  out.regionsOk = S.SPAWNS.filter(s => s.b2).every(s => S.ECOS.regions.has(s.region));
  out.starterClean = S.SPAWNS.filter(s => s.b2 && s.eco).every(s => !(s.x < 600 && s.y < 600));
  // 4) fights: clear the area, then each creature fights the (immortal) player
  P.x = 140; P.y = 300;
  for (let k = 0; k < 400; k++) { const x = 110 + (k % 20) * 3, y = 270 + Math.floor(k / 20) * 3; let ok = true;
    for (let dx = -7; dx <= 7 && ok; dx++) for (let dy = -7; dy <= 7 && ok; dy++) if (S.BLK[S.tAt(Math.floor(x + dx), Math.floor(y + dy))] || S.protAt(x + dx, y + dy)) ok = false;
    if (ok) { P.x = x + .5; P.y = y + .5; break; } }
  const clear = () => { for (const e of S.ents) if (e.kind === 'mon') S.rmEnt(e); };
  const keep = () => { P.hp = S.SF.maxHp(P); P.ghost = false; };
  for (const id of ids) {
    clear(); const m = S.spawnMon(id, 1.2, .4); if (!m) { out.fights[id] = { spawned: false }; continue; }
    const hp0 = 1e6; let hits = 0; const real = S.damagePlayer; const before = P.hp;
    // passive creatures must not start a fight: watch them for a few seconds first
    if (S.ECO[id].temper === 'timid') { step(4, keep); out.passive[id] = { attacked: (m.state === 'tele' || m.state === 'strike'), fled: m.state === 'flee' || Math.hypot(m.x - P.x, m.y - P.y) > 3 }; const c = S.ents.find(e => e === m); S.killMon(m, P); out.fights[id] = { timid: true }; const cc = S.ents.find(e => e.kind === 'corpse' && e.mon === id); out.kills[id] = { corpse: !!cc }; continue; }
    if (S.ECO[id].temper === 'passive') { step(4, keep); out.passive[id] = { attacked: m.target === P && (m.state === 'tele' || m.state === 'strike' || m.state === 'rec') }; m.target = P; m.state = 'chase'; m.lastHurt = S.GT; m.aggroT = S.GT; }
    else { m.target = P; m.state = 'chase'; }
    let strikes = 0, r2 = 0, last = null; const t0 = S.GT;
    for (let i = 0; i < 600 && (strikes < 2 || (S.MON[id].ranged2 && !r2)); i++) { S.update(.02); keep(); if (m.state === 'strike' && last !== 'strike') { strikes++; if (m.mode === 'r2') r2++; } last = m.state; if (S.MON[id].ranged2 && i === 150) { m.x = P.x + 5; m.y = P.y + 1; m.r2At = 0; } }
    out.fights[id] = { spawned: true, strikes, r2, state: m.state, secs: +(S.GT - t0).toFixed(1) };
    // kill it: the corpse carries its loot and its type
    S.killMon(m, P); const c = S.ents.find(e => e.kind === 'corpse' && e.mon === id); out.kills[id] = { corpse: !!c, items: c && c.cont ? c.cont.items.length : null };
  }
  clear();
  // 5) lineup screenshot setup: window.__lineup('variants' | 'own') puts each new creature beside its base in a row (own-art creatures beside the nearest creature of the same kind)
  window.__lineup = which => { clear(); const list = ids.filter(id => which === 'own' ? S.B2[id].own : !S.B2[id].own), row = [];
    list.forEach((id, i) => { const base = S.B2[id].base, dx = -9 + (i % 7) * 3, dy = Math.floor(i / 7) * 5 - 3;
      for (const [t, ox] of [[base, -1.1], [id, .4]]) { const m = S.spawnMon(t, dx + ox, dy); if (m) { m.state = 'idle'; m.sect = 0; m.pacified = S.GT + 999; m.taming = S.GT + 999; m.target = null; m.home = { x: m.x, y: m.y }; row.push(m.id); } } });
    S.closePanel(); return row.length; };
  out.lineup = window.__lineup('variants');
  return out;
})()
