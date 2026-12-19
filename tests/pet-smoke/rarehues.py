# Rare-coloured animals (owner Asmax 2026-12-19, "rare spawn, not pokemon"; shared/rarehues.js, docs/design/RARE_HUES.md).
#   table:    every tameable kind has 2-4 rare coats, each a known coat; pack animals and untameable kinds have none; the chance is
#             one respawn in a thousand (a 200,000-roll sample lands inside a wide band round it).
#   spawning: a respawn of a tameable kind may come in a rare coat (forced here by setting the chance to 1), named for it; the boot
#             fill never does; the creature save keeps the coat and reads it back, an unknown coat is read as none.
#   drawing:  a coated horse is drawn in its coat (its own variant, a different colour from the same horse in its ordinary coat).
#   keeping:  tamed it keeps the coat and its name ("your pale ghostly horse"); Animal Lore names it; the pet save, a bonded pet's
#             spirit, a stable row and the claim, riding (char.mount) and dismounting all keep it; a page reload brings it back.
#   GM:       the GM panel spawns an animal in a chosen coat, and refuses a coat the kind cannot wear (it spawns it plain).
#   cosmetic: a coated horse has the same numbers as a plain one (species row untouched).
# usage: python3 tests/pet-smoke/rarehues.py Shardfall_vX.Y.html [/path/to/chrome] [screenshot dir]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:500]})'))
    if not ok: fails.append(msg)

TABLE = """() => { const H = SF_RAREHUES, SK = __SF.SF.SK, out = {};
  const kinds = Object.keys(SK.TAME_MIN).filter(t => __SF.MON[t] && !SK.PACK_BEASTS[t]);   // a pack animal is bought, never spawned
  out.kinds = kinds.length;
  out.lists = kinds.every(t => { const l = H.list(t); return l.length >= 3 && l.length <= 5 && l[l.length - 1] === 'spectral' && l.every(h => H.HUES[h] && /^#[0-9a-f]{6}$/.test(H.HUES[h].c)); });
  out.eligible = kinds.every(t => H.eligible(__SF.SF, t, __SF.MON[t]));
  out.notPack = !H.eligible(__SF.SF, 'pack_horse') && !H.eligible(__SF.SF, 'orc', __SF.MON.orc) && !H.eligible(__SF.SF, 'skeleton');
  out.okRefuses = H.ok('horse', 'ghostly') && !H.ok('horse', 'ember') && !H.ok('horse', 'nonsense') && !H.ok('horse', 'toString') && H.clean('horse', 42) === undefined;
  out.name = H.name('ghostly', 'horse') === 'pale ghostly horse' && H.name(null, 'horse') === 'horse';
  out.chance = H.CHANCE === 0.001;
  let n = 0; for (let i = 0; i < 200000; i++) if (H.roll(__SF.SF, 'horse', __SF.MON.horse, Math.random)) n++; out.sample = n;
  out.sampleOk = n > 120 && n < 290;   // 200 expected; 6 standard deviations either side
  out.grades = H.alpha('spectral') === 0.5 && H.grade('spectral') === 3 && H.grade('gilded') === 2 && H.grade('sickly') === 1 && /ultra rare spectral/.test(H.lore('spectral'));
  out.noPackRoll = !H.roll(__SF.SF, 'pack_horse', null, () => 0, 1) && !H.roll(__SF.SF, 'orc', __SF.MON.orc, () => 0, 1);
  return out; }"""

SPAWN = """() => { const S = __SF, P = S.P, H = SF_RAREHUES, out = {};
  const sp = S.SPAWNS.filter(s => s.type === 'horse' && !s.camp);
  out.spawners = sp.length;
  const clear = s => { for (const e of S.ents.slice()) if (e.kind === 'mon' && e.sp === s) { s.n--; S.rmEnt(e); } s.next = 0; };
  const others = S.SPAWNS.filter(s => !sp.includes(s)), nexts = others.map(s => s.next); for (const s of others) s.next = 1e12;   // only the horses may spawn
  const keep = { x: P.x, y: P.y }; P.x = 5; P.y = 5;
  // the boot fill never coats one
  H.CHANCE = 1; const a = sp[0]; clear(a); S.spawnTick(true);
  const boot = S.ents.filter(e => e.kind === 'mon' && e.sp === a); out.bootPlain = boot.length > 0 && boot.every(e => !e.hue);
  // a respawn may
  clear(a); for (const s of sp) s.next = s === a ? 0 : 1e12; S.spawnTick(false);
  const re = S.ents.filter(e => e.kind === 'mon' && e.sp === a); out.respawned = re.length;
  out.coated = re.length > 0 && re.every(e => H.ok('horse', e.hue) && e.name === H.name(e.hue, 'horse'));
  H.CHANCE = 0.001; for (const s of others) s.next = nexts[others.indexOf(s)]; P.x = keep.x; P.y = keep.y;
  const m = re[0]; window.__rare = m;
  out.sameNumbers = !!m && S.MON.horse.hp === m.max && !('hue' in S.MON.horse);
  // the creature save keeps the coat; an unknown one is read as none
  const rows = S.saveData().eco.pop.mons, row = rows.find(r => r[0] === m.actorId);
  out.rowHue = !!row && row[13] === m.hue && row.length === 15 && row[12] === null && row[14] === m.q;   // 14: its quality grade (SK.PET_QUALITY)
  const back = S.SIM.unpackCreatures([row, Object.assign(row.slice(), { 0: 'mon:test:1', 13: 'ember' })], { validType: t => !!S.MON[t], capOf: () => 99, maxHp: t => S.MON[t].hp, validHue: H.ok });
  out.rowBack = back.list.length === 2 && back.list[0].hue === m.hue && back.list[1].hue === undefined;
  return out; }"""

DRAW = """() => { const S = __SF, m = window.__rare; S.bsLoad('horse');
  const paint = hue => { const c = document.createElement('canvas'); c.width = 200; c.height = 200; const g = c.getContext('2d');
    const e = { kind: 'mon', type: 'horse', sect: 0, speed: 0, state: '', id: 5, x: 0, y: 0, hue }; S.drawBestiary(g, e, 100, 170);
    const d = g.getImageData(0, 0, 200, 200).data; let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
    return n ? [Math.round(r / n), Math.round(gg / n), Math.round(b / n), n] : null; };
  const semi = hue => { const c = document.createElement('canvas'); c.width = 200; c.height = 200; const g = c.getContext('2d');
    S.drawBestiary(g, { kind: 'mon', type: 'horse', sect: 0, speed: 0, state: '', id: 5, x: 0, y: 0, hue }, 100, 170);
    const d = g.getImageData(0, 0, 200, 200).data; let solid = 0, half = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 200) solid++; else if (d[i] > 90 && d[i] < 160) half++; } return [solid, half]; };
  return { variant: S.bsVariantOf(m), plain: paint(undefined), coat: paint('gilded'), spectral: semi('spectral'), solidPlain: semi(undefined), bad: S.bsVariantOf({ type: 'horse', hue: 'ember', id: 5 }) }; }"""

TAME = """() => { const S = __SF, P = S.P, H = SF_RAREHUES, m = window.__rare, out = {};
  P.skills.animaltaming.v = 1000; P.skills.animallore.v = 1000; P.skills.veterinary.v = 1000;
  for (const e of S.ents.slice()) if (e.kind === 'pet') S.rmEnt(e);
  P.x = m.x + 1; P.y = m.y; m.state = 'idle'; m.target = null;
  out.gradedWild = S.SF.SK.qualOk(m.q) && m.max === S.MON.horse.hp;   // owner 12-19: born to a grade (SK.PET_QUALITY); wild it is its kind
  m.q = 6;
  for (let i = 0; i < 40 && m.kind !== 'pet'; i++) S.TASKS.tame({ m });
  out.gradeHp = m.max === Math.round(S.MON.horse.hp * 1.12);
  out.tamed = m.kind === 'pet' && m.name === 'your ' + H.name(m.hue, 'horse');
  /* Animal Lore can fail its skill check (about 1 in 11 at 100.0) and has a 1 s cooldown (P.cdA.lore): retry until it reads */
  const loreLines = (() => { for (let i = 0; i < 20; i++) { const n = S.LOG.length; P.cdA && (P.cdA.lore = 0); S.loreUse(m); const got = S.LOG.slice(n).map(l => l.t); if (got.some(t => /build:/.test(t))) return got; } return []; })();
  out.lore = loreLines.some(t => /rare/.test(t) && t.includes(H.HUES[m.hue].n));
  out.loreGrade = loreLines.some(t => /build: Exceptional/.test(t));
  const sd = S.saveData(), pr = sd.pets.find(p => p.aid === m.actorId || p.type === 'horse');
  out.petRow = !!pr && pr.hue === m.hue && pr.q === 6;
  out.ghost = petGhostOf(m).hue === m.hue;
  return out; }"""

STABLE = """() => { const S = __SF, P = S.P, out = {}, D = S.stableDev, { ACT, aidOf } = D, m = window.__rare, hue = m.hue;
  const rolf = S.ents.find(e => e.kind === 'npc' && /Rolf/.test(e.name));
  P.x = rolf.x + 1; P.y = rolf.y + .5; P.talkTo = rolf; P.stabled = []; m.x = P.x + .6; m.y = P.y + .6;
  S.SF.addItem(P.pack, S.SF.newItem('gold', 500));
  const aid = aidOf(m); ACT.stablein({ p: aid }); out.inStable = m.gone && P.stabled.length === 1 && P.stabled[0].hue === hue;
  out.rowsKeep = S.stableRows()[0].hue === hue && (S.saveData().char.stabled || [])[0].hue === hue;
  ACT.stableout({ id: aid }); const back = S.ents.find(e => e.kind === 'pet' && !e.gone && e.actorId === aid);
  out.claimed = !!back && back.hue === hue && back.name.includes(SF_RAREHUES.HUES[hue].n);
  window.__rare = back;
  // riding keeps it, and dismounting gives it back in its coat
  back.x = P.x + .8; back.y = P.y; P.sel = back; S.rideMount(back);
  out.ridden = !!P.mount && P.mount.hue === hue && S.saveData().char.mount.hue === hue;
  const h = S.rideDown('quiet'); out.dismounted = !!h && h.hue === hue && h.type === 'horse';
  window.__rare = h; P.sel = h;
  // owner 12-19: a pet deed (src/stables.js stableDeed / stableDeedOut): stabled, deeded, the deed in the pack, claimed back in its coat
  h.x = P.x + .6; h.y = P.y + .6; h.gr = { a: 4 }; const aid2 = aidOf(h); ACT.stablein({ p: aid2 });
  ACT.stabledeed({ id: aid2 }); const deed = P.pack.items.find(i => i.id === 'pet_deed');
  out.deeded = !!deed && P.stabled.length === 0 && deed.pet.hue === hue && deed.pet.gr.a === 4 && /^Pet deed · /.test(S.SF.itemName(deed));
  ACT.stabledeedout({ u: deed.uid }); const d2 = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse' && e.hue === hue);
  out.deedClaimed = !!d2 && !P.pack.items.includes(deed) && d2.gr && d2.gr.a === 4 && d2.bonded === false && d2.q === 6 && /[(]Exceptional[)]$/.test(S.SF.itemName(deed));
  out.deedTip = S.SF.SK.petDeedLines(deed, S.MON.horse).some(l => l[0] === 'Grade' && /^Exceptional/.test(l[1]));
  window.__rare = d2; P.sel = d2;
  return out; }"""

GM = """() => { const S = __SF, P = S.P, out = {};
  const G = GM; G.count = 1; G.hue = 'frost';
  const n0 = S.ents.length; gmSpawn('mon', 'dire_wolf'); const w = S.ents.slice(n0).find(e => e.type === 'dire_wolf');
  out.wolf = !!w && w.hue === 'frost' && w.name === 'frost blue dire wolf';
  const n1 = S.ents.length; G.hue = 'gilded'; gmSpawn('mon', 'dire_wolf'); const w2 = S.ents.slice(n1).find(e => e.type === 'dire_wolf');
  out.refused = !!w2 && !w2.hue;
  const n2 = S.ents.length; G.hue = 'ghostly'; gmSpawn('mon', 'orc'); const o = S.ents.slice(n2).find(e => e.type === 'orc');
  out.orcPlain = !!o && !o.hue;
  G.hue = ''; for (const e of S.ents.slice(n0)) if (e.gmSpawned) S.rmEnt(e);
  return out; }"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=2 if shots else 1)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Hueward', 'template': 'tamer'}); pg.wait_for_timeout(1500)
    pg.evaluate("() => { __SF.closePanel(); const P = __SF.P; P.hp = P.max = 5000; }")
    t = pg.evaluate(TABLE)
    for k in ['lists', 'eligible', 'notPack', 'okRefuses', 'name', 'chance', 'sampleOk', 'noPackRoll', 'grades']: check(t.get(k) is True, 'table: ' + k, t)
    check(t['kinds'] >= 12, 'table: every tameable kind is covered', t['kinds'])
    s = pg.evaluate(SPAWN)
    for k in ['bootPlain', 'coated', 'sameNumbers', 'rowHue', 'rowBack']: check(s.get(k) is True, 'spawn: ' + k, s)
    pg.evaluate("() => __SF.bsLoad('horse')"); pg.wait_for_function("() => !!(__SF.BSR.horse && __SF.BSM.horse)", timeout=30000); pg.wait_for_timeout(300)   # the horse sheet decodes
    d = pg.evaluate(DRAW)
    check(isinstance(d['variant'], str) and d['variant'].startswith('h:'), 'draw: a coated horse draws its own rare variant', d)
    check(d['bad'] != 'h:ember', 'draw: a coat its kind cannot wear is not drawn', d)
    pc, cc = d.get('plain'), d.get('coat')
    check(bool(pc and cc) and sum(abs(pc[i] - cc[i]) for i in range(3)) > 30, 'draw: the coat changes the horse\'s colour', d)
    sp, so = d.get('spectral'), d.get('solidPlain')
    check(bool(sp and so) and sp[0] == 0 and sp[1] > so[0] * 0.5 and so[0] > 500, 'draw: the ultra-rare spectral coat is half see-through', d)
    tm = pg.evaluate(TAME)
    for k in ['gradedWild', 'gradeHp', 'tamed', 'lore', 'loreGrade', 'petRow', 'ghost']: check(tm.get(k) is True, 'tame: ' + k, tm)
    st = pg.evaluate(STABLE)
    for k in ['inStable', 'rowsKeep', 'claimed', 'ridden', 'dismounted', 'deeded', 'deedClaimed', 'deedTip']: check(st.get(k) is True, 'stable/ride: ' + k, st)
    hue = pg.evaluate("() => window.__rare.hue")
    gm = pg.evaluate(GM)
    for k in ['wolf', 'refused', 'orcPlain']: check(gm.get(k) is True, 'gm: ' + k, gm)
    if shots:
        os.makedirs(shots, exist_ok=True)
        pg.evaluate("""() => { const S = __SF, P = S.P, H = SF_RAREHUES, h = window.__rare; P.x += 13; P.y -= 8; h.order = 'stay'; h.x = P.x + 2.6; h.y = P.y - .6; h.sect = 2;
          const put = (type, hue, dx, dy) => { const e = S.spawnMon(type, dx, dy); if (!e) return; e.x = P.x + dx; e.y = P.y + dy; e.state = 'idle'; e.target = null; e.sect = 2; e.home = { x: e.x, y: e.y }; if (hue) { e.hue = hue; e.name = H.name(hue, S.MON[type].n); } e.gmSpawned = true; e.calm = 1e9; };
          const cs = H.list('horse').filter(x => x !== h.hue && x !== 'spectral'); put('horse', null, -2.6, .4); put('horse', cs[0], -.4, 3); put('horse', cs[1], 2.6, 3.2); put('horse', cs[2], -3.2, 3.4); put('horse', 'spectral', 0.4, -1.4);
          S.closePanel(); }""")
        pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(shots, 'rare-horses.png'), clip={'x': 330, 'y': 170, 'width': 620, 'height': 440})
    # a page reload: the pet comes back in its coat
    pg.evaluate("() => __SF.save()"); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(900)
    cont = pg.locator('[data-a=continue],#cc-continue,button:has-text("Continue")').first
    if cont.count(): cont.click()
    pg.wait_for_timeout(1800)
    back = pg.evaluate("() => __SF.ents.filter(e => e.kind === 'pet' && e.type === 'horse' && !e.gone).map(e => [e.hue, e.name])")
    check(any(h == hue and n.startswith('your ') and 'horse' in n and n != 'your horse' for h, n in back), 'reload: the tamed horse comes back in its coat', back)
    qb = pg.evaluate("() => __SF.ents.filter(e => e.kind === 'pet' && e.type === 'horse' && !e.gone).map(e => [e.q, e.max])")
    check(any(q == 6 for q, mx in qb), 'reload: and with its grade', qb)
    check(not errs, 'no page errors', errs[:5])
    b.close()
print(('FAILED: ' + str(len(fails))) if fails else 'all rare-hue checks pass')
sys.exit(1 if fails else 0)
