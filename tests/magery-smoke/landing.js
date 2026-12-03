// SF-QA-009: Rune Gate and Recall land the caster and the followers on legal ground (real map geometry).
// The far gate mouth was checked, but the caster landed 0.7 tiles south-east of it and the pets 0.6 tiles further on with no check:
// a rune marked beside a wall, the shore or a prop put you inside the wall, the water or the prop.
(async () => {
  const S = window.__SF, P = S.P, SF = S.SF, MG = SF.MAGERY, T = S.T, out = {};
  const step = (sec) => { for (let i = 0; i < Math.round(sec / .05); i++) S.update(.05); };
  const W = S.GW, H = S.GH; S.setRng(() => .01);   // every cast succeeds: the scenarios are about where you land
  for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'npc' || e.kind === 'ally' || e.kind === 'pet') { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); }
  P.skills.magery.v = 1000; P.base.int = 100; P.int = 100;
  const book = P.pack.items.find(i => i.id === 'spellbook'); book.spells = MG.SPELLS.map(s => s.id);
  for (const r of Object.keys(MG.REAGENTS)) SF.addItem(P.pack, SF.newItem(r, 60));
  const rune = P.pack.items.find(i => i.id === 'rune');
  // the game's own landing rule: on the map, not a solid tile, not water or a bridge, and the walker's footprint clear (canStand)
  const legal = (x, y, e) => x >= 0 && y >= 0 && x < W && y < H && !S.BLK[S.tAt(Math.floor(x), Math.floor(y))] && ![T.WA, T.BR].includes(S.tAt(Math.floor(x), Math.floor(y))) && S.canStand(e || P, x, y);
  const open = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const t = S.tAt(x + dx, y + dy); if (S.BLK[t] || t === T.WA || t === T.BR || !S.canStand(P, x + dx + .5, y + dy + .5)) return false; } return !S.levelAt(x, y) && !S.protAt(x, y); };
  // a home spot in open country (the caster opens every gate from here)
  let home = null; for (let k = 0; k < 4000 && !home; k++) { const x = 120 + (k % 60) * 3, y = 270 + Math.floor(k / 60) * 3; if (open(x, y, 5)) home = { x: x + .5, y: y + .5 }; }
  out.home = !!home;
  // a mark spot on the surface whose own centre is legal but whose old landing point (+0.7, +0.7) is not, for one kind of obstacle
  const find = (kind) => {
    for (let y = 20; y < H - 20; y++) for (let x = 20; x < W - 20; x++) {
      const mx = x + .5, my = y + .5, t = S.tAt(x, y); if (S.levelAt(x, y) || [T.SD, T.SU].includes(t) || !legal(mx, my)) continue;
      const lx = mx + .7, ly = my + .7, lt = S.tAt(Math.floor(lx), Math.floor(ly)); if (legal(lx, ly)) continue;
      const k = lt === T.WA ? 'coast' : S.BLK[lt] && !S.canStand(P, Math.floor(lx) + .5, Math.floor(ly) + .5) && [T.WL, T.CL].includes(lt) ? 'wall' : !S.BLK[lt] && lt !== T.BR ? 'prop' : null;
      if (k !== kind) continue;
      // a reachable mark: some legal ground within two tiles, on the same level, in sight of the mouth (else no landing is possible)
      let room = false; for (let dy = -2; dy <= 2 && !room; dy++) for (let dx = -2; dx <= 2 && !room; dx++) if ((dx || dy) && legal(mx + dx, my + dy) && !S.levelAt(x + dx, y + dy) && S.los({ x: mx, y: my }, { x: mx + dx, y: my + dy })) room = true;
      if (room) return { x: mx, y: my };
    }
    return null;
  };
  // each gate opens from its own spot near home, so an older gate's mouth (still open for 30 s) never catches the caster
  let spot = 0; const nextSpot = () => { const i = spot++; P.x = home.x + (i % 3 - 1) * 1.5; P.y = home.y + (Math.floor(i / 3) - 1) * 1.5; if (S.PANEL === 'mgate') S.closePanel(); };
  const gateTo = (mark, pets) => {
    rune.mark = { x: mark.x, y: mark.y, name: 'the test mark' }; nextSpot(); P.gateDeb = { until: 0, out: true }; P.mana = 200; P.spellReadyAt = 0; P.held = null; P.prep = null;
    for (const p of pets || []) { p.x = P.x + p.dx; p.y = P.y + p.dy; }
    S.castSlot('magery.52'); step(MG.SPELL['magery.52'].prep + .1); S.ACT.mrune({ u: rune.uid }); const said = S.LOG.slice(-1)[0].t; step(.1);
    const panel = S.PANEL; if (panel === 'mgate') S.ACT.mgate(); return { said, panel, x: P.x, y: P.y, moved: Math.hypot(P.x - home.x, P.y - home.y) > 5 };
  };
  const check = (r, mark) => ({ pos: [r.x, r.y], said: r.said, panel: r.panel, moved: r.moved, legal: legal(r.x, r.y), near: Math.hypot(r.x - mark.x, r.y - mark.y) <= 2.5, sameLevel: S.levelAt(Math.floor(r.x), Math.floor(r.y)) === S.levelAt(Math.floor(mark.x), Math.floor(mark.y)), sight: S.los(mark, r) });
  for (const kind of ['wall', 'coast', 'prop']) { const m = find(kind); out[kind] = m ? check(gateTo(m), m) : 'no spot'; if (m) out[kind].at = [m.x, m.y]; }
  // occupied: a creature stands on the usual landing point in open country, so the caster lands beside it, not inside it
  { const m = { x: home.x + 40, y: home.y }; let ok = open(Math.floor(m.x), Math.floor(m.y), 3); if (!ok) for (let k = 1; k < 200 && !ok; k++) { m.x = home.x + 40 + k; ok = open(Math.floor(m.x), Math.floor(m.y), 3); }
    const d = S.MON.boar, boar = { kind: 'mon', type: 'boar', name: d.n, x: m.x + .7, y: m.y + .7, hp: d.hp, max: d.hp, state: 'idle', home: { x: m.x + .7, y: m.y + .7 }, sect: 0, ward: 0, id: 99001, speed: 0, rooted: 1e9 }; S.ents.push(boar);
    const r = gateTo(m); out.occupied = Object.assign(check(r, m), { clearOfCreature: Math.hypot(r.x - boar.x, r.y - boar.y) >= .55 }); boar.gone = true; S.ents.splice(S.ents.indexOf(boar), 1); }
  // synthetic geometry (restored after): a mark on the last tile of the map, and a mark in a one-tile pocket walled on all sides
  const paint = (tiles) => { const old = tiles.map(([x, y, t]) => [x, y, S.tAt(x, y)]); for (const [x, y, t] of tiles) S.tSet(x, y, t); return () => { for (const [x, y, t] of old) S.tSet(x, y, t); }; };
  { const cells = []; for (let y = H - 3; y < H; y++) for (let x = W - 3; x < W; x++) cells.push([x, y, T.G]); const undo = paint(cells), m = { x: W - .5, y: H - .5 };
    const r = gateTo(m); out.edge = Object.assign(check(r, m), { onMap: r.x < W && r.y < H }); undo(); }
  { const cx = Math.floor(home.x) + 30, cy = Math.floor(home.y), cells = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cells.push([cx + dx, cy + dy, dx || dy ? T.WL : T.G]);
    const undo = paint(cells), m = { x: cx + .5, y: cy + .5 }; const r = gateTo(m); out.pocket = Object.assign(check(r, m), { onMouth: Math.hypot(r.x - m.x, r.y - m.y) < .01 }); undo(); }
  // followers: two pets at heel go through a gate to the wall spot and the shore spot; each stands on legal ground in sight of the caster, not on each other
  const pets = [0, 1].map(i => { const e = S.addEnt({ kind: 'pet', type: 'hound', name: 'pet ' + i, x: home.x, y: home.y, hp: 30, max: 30, state: '', home: { x: home.x, y: home.y }, sect: 0, ward: 0, order: 'follow', slots: 1, target: null, loyal: 100, fedAt: S.GT }); e.dx = i ? .8 : -.8; e.dy = .4; return e; });
  const petCheck = () => ({ legal: pets.every(p => legal(p.x, p.y, p)), came: pets.every(p => Math.hypot(p.x - P.x, p.y - P.y) <= 2.5), sight: pets.every(p => S.los(P, p)), sameLevel: pets.every(p => S.levelAt(Math.floor(p.x), Math.floor(p.y)) === S.levelAt(Math.floor(P.x), Math.floor(P.y))), apart: Math.hypot(pets[0].x - pets[1].x, pets[0].y - pets[1].y) >= .45 });
  for (const kind of ['wall', 'coast']) { const m = find(kind); if (!m) { out['pets_' + kind] = 'no spot'; continue; } gateTo(m, pets); out['pets_' + kind] = petCheck(); }
  // Recall with followers to the wall spot: the caster lands on the mark itself (it was legal when marked), the pets on legal ground
  { const m = find('wall'); if (m) { rune.mark = { x: m.x, y: m.y, name: 'the test mark' }; P.x = home.x; P.y = home.y; for (const p of pets) { p.x = home.x + p.dx; p.y = home.y + p.dy; }
    P.mana = 200; P.spellReadyAt = 0; P.held = null; S.castSlot('magery.32'); step(MG.SPELL['magery.32'].prep + .1); S.ACT.mrune({ u: rune.uid }); out.recallPets = Object.assign({ onMark: Math.hypot(P.x - m.x, P.y - m.y) < .01 }, petCheck()); } }
  // a refused step (the far mouth is blocked) leaves the gate open, the caster where they stood, and does not throw the prompt up again every frame
  { const m = find('wall'); rune.mark = { x: m.x, y: m.y, name: 'the test mark' }; nextSpot(); P.gateDeb = { until: 0, out: true }; P.mana = 200; P.spellReadyAt = 0; P.held = null;
    S.castSlot('magery.52'); step(MG.SPELL['magery.52'].prep + .1); S.ACT.mrune({ u: rune.uid }); step(.1);
    const heavy = SF.newItem('ironbar', 400); P.pack.items.push(heavy); const before = { x: P.x, y: P.y }; const panel = S.PANEL; if (panel === 'mgate') S.ACT.mgate();
    const stayed = Math.hypot(P.x - before.x, P.y - before.y) < .01; step(.3); const reopened = S.PANEL === 'mgate'; P.pack.items.splice(P.pack.items.indexOf(heavy), 1); if (S.PANEL === 'mgate') S.closePanel();
    P.x += 3; step(.1); P.x -= 3; step(1.2); const again = S.PANEL === 'mgate'; if (again) S.ACT.mgate();
    out.refused = { panel, stayed, reopened, promptAfterStepOut: again, crossed: Math.hypot(P.x - m.x, P.y - m.y) <= 2.5 }; }
  S.setRng(null); return out;
})()
