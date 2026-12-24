// In-page bestiary checks against the built game (evaluated by run.py after a character is created).
(async () => {
  const S = window.__SF, P = S.P, B = S.BESTIARY, out = { skipped: B.mobs.map(m => m.id).filter(id => !S.MON[id]), loaded: {}, pixelExact: {}, facing: {}, combat: {} };
  const ids = B.mobs.map(m => m.id).filter(id => S.MON[id]), F = B.frame;   // sheets whose gameplay is not wired yet (no MON entry) are checked by run.py geometry only
  const step = (sec, keep) => { for (let i = 0; i < Math.round(sec / .02); i++) { S.update(.02); if (keep) keep(); } };
  // wait for the embedded sheets to decode (layout sheets decode on first sight in the game, so ask for them all)
  for (const m of B.mobs) S.bsLoad(m.id);
  for (let i = 0; i < 100 && ids.some(id => !S.BSI[id]); i++) await new Promise(r => setTimeout(r, 50));
  const full = {}; for (const id of ids) { const im = new Image(); im.src = B.src[id]; await im.decode(); full[id] = im; }   // the whole sheets: the game keeps only the painted parts of the wide ones (bsPack)
  for (const id of ids) { const im = S.BSI[id]; out.loaded[id] = im ? [im.naturalWidth, im.naturalHeight] : null; }

  // 1) every cell, drawn through the game's own draw path, matches the source pixels exactly (no outline, tint or alpha threshold)
  const src = document.createElement('canvas'), dst = document.createElement('canvas'); src.width = dst.width = F.width; src.height = dst.height = F.height;
  const sg = src.getContext('2d', { willReadFrequently: true }), dg = dst.getContext('2d', { willReadFrequently: true });
  const drawVia = (id, row, col) => { // reproduce drawBestiary's maths into a cell-sized canvas
    /* native scale: the cell contents are checked, not the giants' artScale (v0.72) */ dg.clearRect(0, 0, F.width, F.height); dg.imageSmoothingEnabled = false;
    S.bsBlit(dg, id, 0, row, col, 0, 0, F.width, F.height); };
  for (const id of ids) { let diff = 0, cells = 0;
    const nc = ((B.mobs.find(m => m.id === id) || {}).layout || { columns: [0, 1, 2, 3, 4] }).columns.length;
    for (let r = 0; r < 8; r++) for (let c = 0; c < nc; c++) { sg.clearRect(0, 0, F.width, F.height); sg.drawImage(full[id], c * F.width, r * F.height, F.width, F.height, 0, 0, F.width, F.height); drawVia(id, r, c);
      const a = sg.getImageData(0, 0, F.width, F.height).data, b = dg.getImageData(0, 0, F.width, F.height).data; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { diff++; } cells++; }
    out.pixelExact[id] = { cells, diffBytes: diff }; }
  // Lich Lord rim: count turquoise-ish and semi-transparent rim pixels in its S neutral cell
  { sg.clearRect(0, 0, F.width, F.height); sg.drawImage(full.lich_lord, F.width, 0, F.width, F.height, 0, 0, F.width, F.height); const a = sg.getImageData(0, 0, F.width, F.height).data; let teal = 0, semi = 0;
    for (let i = 0; i < a.length; i += 4) { if (a[i + 3] && a[i + 2] > 150 && a[i + 1] > 150 && a[i] < 120) teal++; if (a[i + 3] > 0 && a[i + 3] < 255) semi++; } out.lichRim = { teal, semi }; }

  // find open, unprotected ground with room around it
  P.x = 140; P.y = 300;
  for (let k = 0; k < 400; k++) { const x = 110 + (k % 20) * 3, y = 270 + Math.floor(k / 20) * 3; let ok = true;
    for (let dx = -6; dx <= 6 && ok; dx++) for (let dy = -6; dy <= 6 && ok; dy++) if (S.BLK[S.tAt(Math.floor(x + dx), Math.floor(y + dy))] || S.protAt(x + dx, y + dy)) ok = false;
    // no tree, rock or prop collider either: a creature that met one on its way in slid along it and could spend the whole
    // 30 s window without reaching the player, so its strike checks failed at random (sheep, skeleton, the pets)
    for (let dx = -7; dx <= 7 && ok; dx += .5) for (let dy = -7; dy <= 7 && ok; dy += .5) if (!S.canStand({ kind: 'mon' }, x + .5 + dx, y + .5 + dy)) ok = false;
    if (ok) { P.x = x + .5; P.y = y + .5; break; } }
  out.spot = [P.x, P.y];
  const home = () => { P.x = out.spot[0]; P.y = out.spot[1]; };   // back to the clear spot before every creature: the telegraph shuffle below (P.x += .01) used to carry the player metres east over the run, into colliders
  for (const e of S.ents) if (e.kind === 'mon' && e.state !== undefined) { e.gone = true; }   // clear the area of wildlife
  const BIG = 1e6, preTick = () => { P.hp = BIG; }, keepAlive = () => { P.hp = S.SF.maxHp(P); };   // the test player cannot die mid-tick (a death resets creature AI)

  // 2) eight facings: approach the player from each screen direction; the latched attack row must be that sector
  const SECT = [90, 135, 180, 225, 270, 315, 0, 45];
  const timid = id => (S.ECO[id] || {}).temper === 'timid';   // deer and hares never start a fight: tested by fleeing and as pets (section 4)
  out.timidIds = ids.filter(timid);
  for (const id of ids) { if (timid(id)) continue; const rows = []; home();
    for (let s = 0; s < 8; s++) {
      const a = SECT[s] * Math.PI / 180, cx = Math.cos(a), cy = Math.sin(a), vx = (cx + 2 * cy) / 2, vy = (2 * cy - cx) / 2, l = Math.hypot(vx, vy), dist = S.MON[id].keep || Math.min(S.MON[id].reach * .6, 1.2);   // a creature that keeps its distance (the ash wisp) starts there, or it backs away instead of striking; capped: the Bellkeeper (reach 2.6) would otherwise be pushed off its tile by a blocked neighbour at the fallback spot
      const m = S.spawnMon(id, -vx / l * dist, -vy / l * dist); m.sect = (s + 4) % 8; m.target = P; m.state = 'chase';
      let row = null; for (let i = 0; i < 40 && row === null; i++) { preTick(); S.update(.02); keepAlive(); if (m.state === 'tele') row = S.bestiaryPose(m).row; }
      rows.push(row); m.gone = true; }
    out.facing[id] = rows; }

  // 3) walk → wind-up → impact → recover in live play, plus the in-game draw call
  for (const id of ids) { if (timid(id)) continue; home(); const d = S.MON[id], seen = { walkCols: new Set(), windupCol: null, impactCol: null, recoverCol: null, idleCol: null, rowLocked: true, hits: 0, drawn: false };
    const m = S.spawnMon(id, 5, 0); m.sect = 0;
    // idle pose while standing
    preTick(); S.update(.02); keepAlive(); m.speed = 0; m.state = 'idle'; seen.idleCol = S.bestiaryPose(m).col;
    m.target = P; m.state = 'chase'; const hp0 = P.hp; let dmgSeen = 0;
    const orig = S.damagePlayer; let atkRow = null, prevPh = null;
    for (let i = 0; i < 1500; i++) {
      const lh = P.lastHit, it = m.impactT; preTick(); S.update(.02); if (P.lastHit !== lh) dmgSeen++; if (m.impactT !== it) seen.strikes = (seen.strikes || 0) + 1; seen.died = seen.died || !!P.ghost; keepAlive();
      const p = S.bestiaryPose(m);
      if (p.ph === 'walk' || p.ph === 'run') seen.walkCols.add(p.col);   // a chasing horse gallops (A.run)
      const inAtk = ph => ph === 'windup' || ph === 'impact' || ph === 'recover';
      if (p.ph === 'windup' && !inAtk(prevPh)) atkRow = p.row;   // a new attack latches its own row
      if (p.ph === 'windup') { seen.windupCol = p.col; P.x += .01; }   // player shuffles mid-telegraph; the pose must not turn   // player shuffles mid-telegraph; the pose must not turn
      if (p.ph === 'windup' || p.ph === 'impact' || p.ph === 'recover') { if (atkRow !== null && p.row !== atkRow) { seen.rowLocked = false; seen.lockFail = seen.lockFail || { i, state: m.state, ph: p.ph, row: p.row, latched: atkRow, prevPh, sect: m.sect, atkRow: m.atkRow, st: m.st, atkSt: m.atkSt, impactT: m.impactT, GT: S.GT, mode: m.mode }; } }
      if (p.ph === 'impact') seen.impactCol = p.col;
      if (p.ph === 'recover') seen.recoverCol = p.col;
      prevPh = p.ph;
      if (i % 25 === 0) { S.render(); seen.drawn = seen.drawn || !!m.pose; }
      if (seen.recoverCol !== null && seen.walkCols.size >= 3 && dmgSeen > 0) break;
    }
    seen.walkCols = [...seen.walkCols].sort(); seen.struck = m.impactT != null; seen.hpEvents = dmgSeen;
    out.combat[id] = seen; m.gone = true; void orig; void hp0; void d; }

  // 4) timid wildlife (deer, hares): AI unchanged. (a) it bolts from the player on the walk cycle, its row turned away from the player;
  //    (b) tamed and ordered to attack, its strike plays impact → recover on a latched row and lands through combat.
  out.timid = {};
  for (const id of out.timidIds) { home(); const r = { fleeCols: new Set(), fleeRows: new Set(), away: 0, fleeFrames: 0, fled: false, impactCol: null, recoverCol: null, rowLocked: true, petHits: 0, petStrikes: 0, drawn: false };
    const m = S.spawnMon(id, 2.2, 1.2); m.sect = 0;
    for (let i = 0; i < 150; i++) { preTick(); S.update(.02); keepAlive(); const p = S.bestiaryPose(m);
      if (m.state === 'flee') r.fled = true;
      if (m.state === 'flee' && p.ph === 'walk') { r.fleeCols.add(p.col); r.fleeRows.add(p.row);
        const a = Math.atan2(m.y - P.y, m.x - P.x), sx = Math.cos(a) - Math.sin(a), sy = (Math.cos(a) + Math.sin(a)) / 2;   // screen-space bearing from the player
        const ang = (Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360, toward = SECT.reduce((b, v, k) => Math.abs(((ang - v + 540) % 360) - 180) < Math.abs(((ang - SECT[b] + 540) % 360) - 180) ? k : b, 0);
        const off = Math.min((p.row - toward + 8) % 8, (toward - p.row + 8) % 8); r.fleeFrames++; if (off <= 2) r.away++; else r.awayFail = r.awayFail || { row: p.row, away: toward, i }; }
      if (i % 25 === 0) { S.render(); r.drawn = r.drawn || !!m.pose; } }
    m.gone = true;
    const pet = S.spawnMon(id, 1.5, 0); pet.kind = 'pet'; pet.order = 'follow'; pet.slots = 1; pet.state = ''; pet.target = null;
    const foe = S.spawnMon('rat', 3.2, 0), fx = foe.x, fy = foe.y; foe.hp = foe.max = 1e6; pet.order = 'attack'; pet.tgt = foe;   // a sturdy target pinned in place
    let latched = null, prev = null; const petHp = pet.hp;
    for (let i = 0; i < 500; i++) { const h = foe.hp, it = pet.impactT; preTick(); S.update(.02); keepAlive(); if (foe.hp < h) r.petHits++; if (pet.impactT !== it) r.petStrikes++; foe.x = fx; foe.y = fy; pet.hp = petHp; const p = S.bestiaryPose(pet);
      if (p.ph === 'impact' && prev !== 'impact') latched = p.row;
      if ((p.ph === 'impact' || p.ph === 'recover') && latched !== null && p.row !== latched) r.rowLocked = false;
      if (p.ph === 'impact') r.impactCol = p.col; if (p.ph === 'recover') r.recoverCol = p.col; prev = p.ph;
      if (r.recoverCol !== null && r.petStrikes >= 3) break; }
    r.petCtrl = pet.ctrl; pet.gone = true; foe.gone = true; r.fleeCols = [...r.fleeCols].sort((a, b) => a - b); r.fleeRows = [...r.fleeRows].sort((a, b) => a - b); out.timid[id] = r; }

  // 5) fallback: while a sheet is not decoded the creature is still drawn (procedural art), never invisible
  { const id = out.timidIds[0] || ids[0], keep = S.BSI[id]; delete S.BSI[id]; const m = S.spawnMon(id, 1, 1); let threw = null;
    try { S.render(); } catch (err) { threw = String(err); } out.fallback = { id, threw, poseSet: !!m.pose }; S.BSI[id] = keep; m.gone = true; }
  // 6) creature motion (src/creature-motion.js): a first-pack creature breathes where it stands, its steps follow the ground it covers,
  //    and a creature drawn at another size than its art is resampled once per cell
  { const shot = m => { const c = document.createElement('canvas'); c.width = c.height = 420; const g = c.getContext('2d'); S.drawBestiary(g, m, 210, 360); return c.toDataURL(); };
    out.motion = {}; for (const id of Object.keys(S.CMO)) { if (!S.BSR[id] || S.BMOB[id] && S.BMOB[id].layout) continue;
      const m = S.spawnMon(id, 6, 0), r = { stand: 0, still: true, cols: new Set(), idleCol: null }; m.sect = 7; m.speed = 0; m.state = 'idle'; m.target = null;
      r.idleCol = S.bestiaryPose(m).col; const seen = new Set(); for (let i = 0; i < 48; i++) { seen.add(shot(m)); S.skipGT(.12); } r.stand = seen.size;
      m.speed = 2; const a = S.bestiaryPose(m).wph, b = S.bestiaryPose(m).wph; r.still = a === b;                    // held in place: the legs do not run on
      for (let i = 0; i < 80; i++) { m.x += .05; const p = S.bestiaryPose(m); if (p.ph === 'walk') r.cols.add(p.col); } r.cols = [...r.cols].sort((x, y) => x - y);
      let threw = null; try { shot(m); } catch (err) { threw = String(err); } r.threw = threw; m.gone = true; out.motion[id] = r; }
    { const m = S.spawnMon('orc', 6, 0), rows = []; m.speed = 0; m.state = 'idle'; m.target = null; m.sect = 0; S.bestiaryPose(m); S.skipGT(.05); S.bestiaryPose(m);   // turning: from facing 0 to facing 4, through the facings between
      m.sect = 4; for (let i = 0; i < 30; i++) { const r = S.bestiaryPose(m).row; if (rows[rows.length - 1] !== r) rows.push(r); S.skipGT(.02); } out.turn = rows; m.gone = true; }
    const big = Object.keys(S.MON).filter(id => (S.MON[id].artScale || 1) > 1.4 && S.BSR[id])[0], n0 = S.BSS.size, m = S.spawnMon(big, 6, 0); m.sect = 0; m.speed = 0; m.state = 'idle';
    const u = shot(m), n1 = S.BSS.size; shot(m); out.scaled = { id: big, added: n1 - n0, again: S.BSS.size - n1, drawn: u.length > 3000, bytes: S.BSSM.bytes, max: S.BSSM.max, share: (() => { const c = [...S.BSS.entries()].filter(([k]) => k.startsWith(big + '#') && !k.endsWith('w')).map(([, c]) => c.width * c.height), f = Math.round(S.BESTIARY.frame.width * S.MON[big].artScale); return c.length ? Math.max(...c) / (f * f) : 1; })() }; m.gone = true; }
  return out;
})()
