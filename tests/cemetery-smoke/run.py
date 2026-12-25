# Town cemeteries (v0.92) in the real game (Playwright + Chrome):
#   python3 tests/cemetery-smoke/run.py Shardfall_v0.92.html [/path/to/chrome]
# Every starting town has a fenced cemetery outside its guard zone (src/cemeteries.js); the plan was built on open ground;
# headstones, fence and gate use the cemetery kit; the gate leads back to town on foot; the yard spawns easy undead by day,
# more at night with a skeletal knight, and a rare lich only at night and never at world fill; a cemetery kill gets the
# first-loot extras (the capital's too: Abeerdoom's own cemetery, built with the capital, keeps its layout and spawns); the ghoul is a Bestiary 2.0 variant of the zombie; no page errors.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:600]))
  if not c: fails.append(msg)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
  # the game's loop is held until the starting spawns are read (check 4), so nothing has walked off yet: "at the start" means at the start
  pg.add_init_script("window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); window.__free = () => { window.__rafHold = false; raf(window.__rafCb); }; }")
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(1500)
  ev = lambda body: pg.evaluate('() => { const S = __SF, out = {}; ' + body + '; return out; }')
  # 1. one cemetery per starting town (Abeerdoom's comes with the capital), built, outside the guard zone but near it
  r = ev("""const towns = S.SF.CREATION.TOWNS.map(t => t.id).filter(t => t !== 'abeerdoom'); out.towns = towns;
    out.missing = towns.filter(t => !S.CEMETERIES.some(c => c.town === t)); out.log = S.CEM_LOG; out.bad = [];
    for (const c of S.CEMETERIES) { const [x0, y0, x1, y1] = c.box; let near = 1e9;
      for (let y = y0 - 40; y <= y1 + 40; y++) for (let x = x0 - 40; x <= x1 + 40; x++) { const inBox = x >= x0 && x <= x1 && y >= y0 && y <= y1;
        if (S.protAt(x, y)) { if (inBox) out.bad.push(c.id + ' protected ' + x + ',' + y); near = Math.min(near, Math.max(x0 - x, x - x1, 0) + Math.max(y0 - y, y - y1, 0)); } }
      if (near < 6 || near > 40) out.bad.push(c.id + ' guard zone at ' + near + ' tiles'); }""")
  check(not r['missing'], f"every starting town has a cemetery ({', '.join(r['towns'])})", r['missing'])
  check(all(l['ok'] for l in r['log']) and len(r['log']) == len(r['towns']), 'every cemetery was built on open ground', r['log'])
  check(not r['bad'], 'no cemetery tile is protected; each lies 6-40 tiles from its town\'s guard zone', r['bad'])
  # 2. fence, headstones, graves and gate; the kit draws them; the zone has the cemetery's name
  r = ev("""out.c = []; const T = S.T; for (const c of S.CEMETERIES) { const [x0, y0, x1, y1] = c.box; let fn = 0, gv = 0, gaps = 0, mk = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const t = S.tAt(x, y), e = x === x0 || x === x1 || y === y0 || y === y1; if (S.CEMK[y * S.GW + x]) mk++;
        if (e) { if (t === T.FN) fn++; else gaps++; } else if (t === T.GV) gv++; }
      out.c.push([c.id, fn, gaps, gv, mk === (x1 - x0 + 1) * (y1 - y0 + 1), S.zoneAt(Math.floor(c.x), Math.floor(c.y))]); }
    out.kit = ['fence_iron_x', 'fence_iron_z', 'fence_iron_post', 'gate_iron_x', 'gate_iron_z', 'grave_stone_1', 'grave_stone_8', 'grave_mound_z', 'grave_open_z', 'bones_skulls', 'crypt_stone', 'tree_dead_oak'].filter(k => !S.ENV_SPR[k]);""")
  check(not r['kit'], 'the cemetery kit sprites are in the build', r['kit'])
  check(all(c[2] == 2 and c[1] > 40 for c in r['c']), 'each cemetery is fenced all round with one two-tile gate', r['c'])
  check(all(c[3] >= 15 for c in r['c']), 'each cemetery has rows of graves (15+ headstones)', [(c[0], c[3]) for c in r['c']])
  check(all(c[4] for c in r['c']), 'every cemetery tile is marked for the cemetery kit')
  check(all(c[5] == 'cem_' + c[0] for c in r['c']), 'standing in a cemetery names it', [(c[0], c[5]) for c in r['c']])
  # 3. on foot: from inside the yard through the gate to the town's shrine (tile flood fill on the game's canStand)
  r = ev("""out.unreached = []; for (const c of S.CEMETERIES) { const sh = S.SHRINES.find(s => s.id === c.town) || { x: 92, y: 300 }; const [x0, y0, x1, y1] = c.box;
      const bx0 = Math.min(x0, sh.x) - 30, by0 = Math.min(y0, sh.y) - 30, bx1 = Math.max(x1, sh.x) + 30, by1 = Math.max(y1, sh.y) + 30, w = bx1 - bx0 + 1, seen = new Uint8Array(w * (by1 - by0 + 1));
      const st = (x, y) => S.canStand(S.P, x + .5, y + .5), q = [[Math.floor(c.x), Math.floor(c.y)]]; let found = false;
      while (q.length && !found) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b2 = y + dy; if (a < bx0 || b2 < by0 || a > bx1 || b2 > by1 || seen[(b2 - by0) * w + a - bx0]) continue;
        seen[(b2 - by0) * w + a - bx0] = 1; if (!st(a, b2)) continue; if (Math.hypot(a - sh.x, b2 - sh.y) < 4 || (c.town === 'skara' && S.zoneAt(a, b2) === 'skaraland')) { found = true; break; } q.push([a, b2]); } }
      if (!found) out.unreached.push(c.id); }""")
  check(not r['unreached'], 'from every cemetery you can walk out of the gate to the town shrine (Brackenwold: to its ferry landing; the town is on its island)', r['unreached'])
  # 4. spawns: easy dead by day only, inside the fence; the night brings more and a knight; the lich is rare and night-only
  r = ev("""out.sp = S.SPAWNS.filter(s => s.cem && s.cem !== 'abeerdoom').map(s => [s.cem, s.type, s.max, s.nightMax || 0, s.delay || 0, s.region]);
    out.regions = S.CEMETERIES.map(c => (S.ECOS.regions.get('cemetery:' + c.id) || {}).kind);
    out.day = S.ents.filter(e => e.kind === 'mon' && e.sp && e.sp.cem && e.sp.cem !== 'abeerdoom' && !e.gone).map(e => { const c = S.cemAt(Math.floor(e.x), Math.floor(e.y)); return [e.sp.cem, e.type, c ? c.id : null]; });""")
  types = {}
  for s in r['sp']: types.setdefault(s[0], {})[s[1]] = s
  check(all(set(t) == {'skeleton', 'zombie', 'ghoul', 'skeletal_knight', 'lich'} for t in types.values()) and len(types) == len(r['regions']), 'each cemetery spawns skeletons, zombies, ghouls, a skeletal knight and a lich', types)
  check(all(k == 'graveyard' for k in r['regions']), 'each cemetery is a graveyard region', r['regions'])
  check(all(sum(s[2] for s in t.values()) <= 4 and t['skeletal_knight'][2] == 0 and t['lich'][2] == 0 for t in types.values()), 'by day at most four easy undead per cemetery; no knight or lich')
  check(all(t['lich'][3] == 1 and t['lich'][4] >= 900 and t['skeletal_knight'][3] == 1 for t in types.values()), 'at night one knight; one lich at most, with a long wait between risings')
  check(r['day'] and all(d[1] in ('skeleton', 'zombie', 'ghoul') and d[2] == d[0] for d in r['day']), f"{len(r['day'])} undead stand in their cemeteries at the start, all easy ones", r['day'][:12])
  pg.evaluate("() => window.__free()"); pg.wait_for_timeout(300)
  r = ev("""const c = S.CEMETERIES.find(c => c.id === 'vespar'); S.P.x = c.x + 60; S.P.y = c.y + 60; S.ECOS.period = 'night';
    for (const s of S.SPAWNS) if (s.cem === 'vespar') s.next = 0; for (let i = 0; i < 6; i++) { for (const s of S.SPAWNS) if (s.cem === 'vespar') s.next = 0; S.spawnTick(false); }
    out.night = S.ents.filter(e => e.kind === 'mon' && e.sp && e.sp.cem === 'vespar' && !e.gone).map(e => e.type);""")
  check('skeletal_knight' in r['night'] and 'lich' in r['night'] and r['night'].count('skeleton') >= 3, 'at night the Vespar cemetery fills: more skeletons, a skeletal knight, and the lich can rise', r['night'])
  # 4b. the capital's cemetery (src/abeerdoom.js, not a CEMETERIES row): its spawners carry the cemetery mark and keep their counts
  r = ev("""out.ab = S.SPAWNS.filter(s => s.region === 'graves:abeerdoom').map(s => [s.type, s.max, s.nightMax || 0, s.delay || 0, s.cem || null, s.r]);""")
  check(r['ab'] == [['skeleton', 3, 6, 0, 'abeerdoom', 22], ['zombie', 2, 3, 0, 'abeerdoom', 20], ['ghoul', 1, 2, 0, 'abeerdoom', 20], ['skeletal_knight', 0, 1, 0, 'abeerdoom', 16], ['lich', 0, 1, 1800, 'abeerdoom', 8]],
        'Abeerdoom cemetery: same five spawners, counts and radii as before, now marked as a cemetery for first loot', r['ab'])
  # 5. first loot: a cemetery kill rolls the extras (forced dice), a lich always leaves an enchanted weapon
  r = ev("""S.setRng(() => 0.001); const out2 = [];
    for (const type of ['skeleton', 'lich']) { const m = S.ents.find(e => e.kind === 'mon' && e.type === type && e.sp && e.sp.cem && !e.gone); if (!m) { out2.push([type, null]); continue; }
      const n0 = S.ents.length; S.killMon(m, S.P); const corpse = S.ents.filter(e => e.kind === 'corpse' && e.mon === type).pop(); out2.push([type, corpse ? corpse.cont.items.map(i => i.id + (i.magic || i.mods || i.ench ? '*' : '')) : null]); }
    S.setRng(null); out.loot = out2;""")
  sk = dict(r['loot']).get('skeleton') or []; li = dict(r['loot']).get('lich') or []
  check(any(i.startswith('bone_') for i in sk) and any(i.startswith('garlic') for i in sk) and any(i.startswith('bandage') for i in sk), 'a cemetery skeleton can drop bone armour, garlic and bandages', sk)
  check(any(i.startswith('broadsword') or i.startswith('mace') for i in li) and any(i.startswith('black_pearl') for i in li), 'a cemetery lich leaves reagents and a weapon', li)
  # 5b. the same forced dice (0.001) on a real Abeerdoom cemetery skeleton, a Vespar one and an ordinary wilderness skeleton:
  # both cemeteries roll the extras, the wild one keeps its ordinary table
  r = ev("""const items = c => c ? c.cont.items.map(i => i.id) : null, out2 = {};
    const kill = m => { S.killMon(m, S.P); return items(S.ents.filter(e => e.kind === 'corpse' && e.mon === m.type).pop()); };
    const spAb = S.SPAWNS.find(s => s.region === 'graves:abeerdoom' && s.type === 'skeleton'), spVe = S.SPAWNS.find(s => s.cem === 'vespar' && s.type === 'skeleton');
    const live = sp => S.ents.find(e => e.kind === 'mon' && e.sp === sp && !e.gone);
    for (const sp of [spAb, spVe]) if (!live(sp)) { S.P.x = sp.x + 50; S.P.y = sp.y + 50; sp.next = 0; S.spawnTick(false); }
    S.setRng(() => 0.001);
    const ab = live(spAb), ve = live(spVe); out2.ab = ab ? kill(ab) : null; out2.ve = ve ? kill(ve) : null;
    const w = S.spawnMon('skeleton', 4, 0); w.sp = null; out2.wild = kill(w);
    S.setRng(null); out.loot = out2;""")
  L = r['loot']; extra = lambda li: li is not None and any(i.startswith('bone_') for i in li) and 'garlic' in li and 'bandage' in li
  check(extra(L['ab']), 'an Abeerdoom cemetery skeleton rolls the first-loot extras (bone armour, garlic, bandages)', L['ab'])
  check(extra(L['ve']), 'a Vespar cemetery skeleton rolls the same extras', L['ve'])
  check(L['wild'] is not None and 'garlic' not in L['wild'] and 'bandage' not in L['wild'] and not any(i.startswith('bone_') for i in L['wild']), 'a wilderness skeleton keeps its ordinary loot', L['wild'])
  # 5c. the lich's enchanted weapon carries a magic property on a low and on a high roll (the real cemLoot)
  r = ev("""out.l = []; for (const v of [0.001, 0.5, 0.9, 0.999]) { S.setRng(() => v); const cont = { items: [] }; S.cemLoot(cont, { type: 'lich', sp: { cem: 'vespar' } }); S.setRng(null);
      const w = cont.items.find(i => i.id === 'broadsword' || i.id === 'mace'); out.l.push([v, w ? w.id : null, w && w.magic ? w.magic.k + w.magic.l : null]); }""")
  check(all(x[1] and x[2] for x in r['l']), 'the lich always leaves an enchanted weapon (magic property at rolls 0.001, 0.5, 0.9, 0.999)', r['l'])
  # 6. the ghoul: a Bestiary 2.0 variant of the zombie on the zombie's art, an undead night walker
  r = ev("""const g = S.MON.ghoul, z = S.MON.zombie; out.g = g ? [g.hp, z.hp, g.art, g.speed, z.speed, S.ECO.ghoul.f, S.ECO.ghoul.temper] : null;""")
  g = r['g']
  check(g and g[0] > g[1] and g[2] == 'zombie' and g[3] > g[4] and g[5] == 'undead' and g[6] == 'hostile', 'the ghoul is a tougher, quicker zombie variant (undead, hostile, zombie art)', g)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print(f"\n{len(fails)} FAILED" if fails else "\nall cemetery checks passed"); sys.exit(1 if fails else 0)
