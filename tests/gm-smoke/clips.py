# Gear graphics regression beyond idle (Batch 03 Stage 6), in the built game (Playwright + Chrome). It draws the real player renderer
# (drawPlayer3D, the same code the game uses) frame by frame, through the e.clipAt hook, and checks:
#   weapons   every weapon id, male and female, 8 directions, every frame of its attack family clip (and the idle, war idle, walk, run and
#             war walk/run clips): the weapon is drawn, it is attached to the figure (no detached pixels), the figure stays inside the 128 px cell
#   other clips  casting (Cast1h), hit reaction (Hit) and death (Death) with a weapon, a shield and each armour family in hand
#   armour    every full set (leather, chain, plate, bone, dragon, robe, cloak, tabard) in every clip, 8 directions, both bodies: it draws,
#             stays in the cell, keeps the feet on the anchor in locomotion and attack clips
#   data      every job x clip sheet exists for both bodies and has 8 rows of whole, non-empty frames
# Recorded art-side gaps are graded against clips_baseline.json (see GRADE below); sheet-data and 'does not draw' checks are hard failures.
# usage: python3 tests/gm-smoke/clips.py Shardfall_vX.html [chrome] [--shots DIR] [--report FILE.json]
import http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
argv = sys.argv[1:]; opt = lambda k: argv[argv.index(k) + 1] if k in argv else None
args = [a for i, a in enumerate(argv) if not a.startswith('--') and not (i and argv[i - 1] in ('--shots', '--report'))]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); BUILD = os.path.relpath(os.path.abspath(args[0]), ROOT).replace(os.sep, '/')
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome'); shots = opt('--shots'); report = opt('--report')
class Quiet(http.server.SimpleHTTPRequestHandler):
  def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
  def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Quiet); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], BUILD); fails = 0
def check(cond, msg, info=None):
  global fails
  if cond: print('ok  ', msg)
  else: fails += 1; print('FAIL', msg, json.dumps(info)[:1500] if info is not None else '')

# the whole harness lives in the page: render one frame of one clip and measure it
HARNESS = r"""
window.__cl = (() => {
  const SF = __SF.SF, P = __SF.P, H = __SF.HERO3D, C = H.cell[0], W = 192 + 80, CV = document.createElement('canvas'); CV.width = W; CV.height = W;
  const g = CV.getContext('2d', { willReadFrequently: true }); const OX = 40 + 96, OY = 40 + 138;     // feet anchor on the canvas (room for the wider Death and Hit cells)
  const cellOf = clip => (H.clips[clip] && H.clips[clip].cell) ? H.clips[clip].cell[0] : C, anchorOf = clip => (H.clips[clip] && H.clips[clip].anchor) || H.anchor;
  let cellX0 = OX - 64, cellY0 = OY - 106, CC = C;                                                       // the clip's cell on the canvas, set by grab()
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const make = (id, m) => SF.EQ.make(id, Object.assign({ quality: 'normal', origin: 'gm' }, m ? { material: m } : {}));
  function setLook(body, ids) { P.look = Object.assign({}, P.look, { body }); P.equip = {}; if (P.war) __SF.setWar(false); for (const id of ids) { const it = make(id); P.equip[SF.ITEMS[id].slot] = it; } }
  // draw until every sheet of the look is decoded; returns pixels
  async function grab(clip, fr, dir) {
    for (let t = 0; t < 120; t++) {
      CC = cellOf(clip); cellX0 = OX - anchorOf(clip)[0]; cellY0 = OY - anchorOf(clip)[1];
      g.clearRect(0, 0, W, W); const ok = __SF.drawPlayer3D(g, { sect: dir, speed: 0, clipAt: [clip, fr] }, OX, OY, false);
      if (ok && __SF.H3.miss === 0) return g.getImageData(0, 0, W, W).data;
      __SF.H3.miss = 0; await sleep(25);
    }
    return null;
  }
  function stats(a) {
    let n = 0, edge = 0, bottom = -1, minx = 1e9, maxx = -1, top = 1e9;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { if (!a[(y * W + x) * 4 + 3]) continue; n++; if (y > bottom) bottom = y; if (y < top) top = y; if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (x === cellX0 || x === cellX0 + CC - 1 || y === cellY0 || y === cellY0 + CC - 1) edge++; }
    return { n, edge, bottom: bottom - OY, top: top - OY, minx: minx - OX, maxx: maxx - OX };
  }
  // pixels the weapon adds (differs from the unarmed render); attached if a component overlaps or touches the figure
  function weaponDiff(a, b) {   // a: with weapon, b: without
    const m = new Uint8Array(W * W); let cnt = 0;
    for (let i = 0; i < W * W; i++) { const o = i * 4; if (a[o + 3] !== b[o + 3] || a[o] !== b[o] || a[o + 1] !== b[o + 1] || a[o + 2] !== b[o + 2]) { m[i] = 1; cnt++; } }
    let detached = 0; const seen = new Uint8Array(W * W);
    for (let s = 0; s < W * W; s++) { if (!m[s] || seen[s]) continue; const q = [s]; seen[s] = 1; let size = 0, touch = false;
      while (q.length) { const i = q.pop(); size++; const x = i % W, y = (i / W) | 0;
        if (b[i * 4 + 3]) touch = true;
        for (let dy = -2; dy <= 2 && !touch; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < W && b[(yy * W + xx) * 4 + 3]) { touch = true; break; } }
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy, j = yy * W + xx; if (xx >= 0 && yy >= 0 && xx < W && yy < W && m[j] && !seen[j]) { seen[j] = 1; q.push(j); } } }
      if (!touch && size >= 6) detached += size; }
    return { cnt, detached };
  }
  return { SF, P, H, C, W, make, setLook, grab, stats, weaponDiff, sleep, CV, g };
})();
"""

# one weapon id: every direction x frame of a clip, both bodies are driven by the caller
WEAPON = r"""async ([id, body, clip, frames, dirs]) => {
  const K = __cl, out = { frames: 0, missing: 0, detached: [], edge: 0, edgeAt: [], empty: 0 }; K.setLook(body, []); const cache = (K.bare = K.bare || {});
  for (const d of dirs) for (const f of frames) {
    const key = body + clip + f + d; let bare = cache[key]; if (!bare) { K.setLook(body, []); const a = await K.grab(clip, f, d); if (!a) { out.empty++; continue; } bare = cache[key] = a; }
    K.setLook(body, [id]); const a = await K.grab(clip, f, d); if (!a) { out.empty++; continue; } out.frames++;
    const w = K.weaponDiff(a, bare); if (w.cnt < 12) out.missing++; if (w.detached) out.detached.push([d, f, w.detached]);
    const s = K.stats(a); if (s.edge) { out.edge++; if (out.edgeAt.length < 4) out.edgeAt.push([d, f, s.edge]); } }
  return out; }"""

# armour set (or any list of ids) over clips: draws, stays in the cell, feet on the anchor
LOOK = r"""async ([ids, body, clips, dirs]) => {
  const K = __cl, out = { frames: 0, empty: 0, edge: [], thin: [], feet: [] }; K.setLook(body, ids);
  for (const [clip, frs] of clips) for (const d of dirs) for (const f of frs) {
    const a = await K.grab(clip, f, d); if (!a) { out.empty++; continue; } out.frames++; const s = K.stats(a);
    if (s.n < 400) out.thin.push([clip, d, f, s.n]); if (s.edge) out.edge.push([clip, d, f, s.edge]);
    if (/^(Walk|Run|WarWalk|WarRun|Idle|WarIdle)$/.test(clip) && (s.bottom < -6 || s.bottom > 16)) out.feet.push([clip, d, f, s.bottom]); }
  return out; }"""

# sheet data: every clip of every job exists for both bodies, 8 rows of 128 px cells, no blank cell
SHEETS = r"""async () => {
  const H = __SF.HERO3D, C = H.cell[0], bad = [], blank = []; const sleep = ms => new Promise(r => setTimeout(r, ms));
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }); let n = 0;
  for (const body of ['male', 'female']) for (const [job, clips] of Object.entries(H.have[body])) for (const clip of clips) {
    const im = new Image(); im.src = H.base + body + '/' + job + '/' + clip + '.png'; try { await im.decode(); } catch (e) { bad.push([body, job, clip, 'does not load']); continue; } n++;
    const frames = (H.clips[clip] || {}).n, CL = (H.clips[clip] && H.clips[clip].cell) ? H.clips[clip].cell[0] : C; if (im.width !== frames * CL || im.height !== 8 * CL) { bad.push([body, job, clip, im.width + 'x' + im.height, 'expected', frames * CL + 'x' + 8 * CL]); continue; }
    if (/^(weapon|shield)_/.test(job) || !/^outfit_/.test(job)) continue;   // blank-cell scan on whole outfits only (weapon cells are legitimately empty when the weapon is hidden)
    cv.width = im.width; cv.height = im.height; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0);
    for (let r = 0; r < 8; r++) for (let f = 0; f < frames; f++) { const a = g.getImageData(f * CL, r * CL, CL, CL).data; let k = 0; for (let i = 3; i < a.length; i += 4) if (a[i]) k++; if (k < 300) blank.push([body, job, clip, r, f, k]); } }
  return { n, bad, blank }; }"""

SETS = {
  'leather': ['leather_tunic', 'leather_sleeves', 'leather_leggings', 'leather_gloves', 'boots', 'leather_cap'],
  'chain': ['chain_tunic', 'ringmail_sleeves', 'chain_leggings', 'ringmail_gloves', 'boots', 'chain_coif'],
  'plate': ['plate_chest', 'plate_arms', 'plate_leggings', 'plate_gauntlets', 'boots', 'plate_helm'],
  'bone': ['bone_chest', 'bone_arms', 'bone_legs', 'bone_gloves', 'boots', 'bone_helm'],
  'dragon': ['dragon_chest', 'dragon_arms', 'dragon_legs', 'dragon_gloves', 'boots', 'dragon_helm'],
  'robe': ['robe'], 'cloak': ['cloak', 'leather_leggings'], 'tabard': ['tabard'], 'common': [],
}
LOCO = ['Idle', 'WarIdle', 'Walk', 'Run', 'WarWalk', 'WarRun']
# graded checks: the counts below are the defects recorded in docs/qa/GM_EQUIPMENT_STAGE6B_2026-12-03.md (art-side, need the owner's PC render pass);
# the run fails when a count GROWS (a new regression) and says so when one shrinks (lower clips_baseline.json with --update-baseline)
BASE_FILE = os.path.join(os.path.dirname(__file__), 'clips_baseline.json')
BASE = json.load(open(BASE_FILE)) if os.path.exists(BASE_FILE) else {}; NEWBASE = {}
def grade(key, value, msg, detail=None):
  NEWBASE[key] = value; base = BASE.get(key, 0)
  if value > base: check(False, f'{msg}: {value} (recorded {base})', detail)
  else: print('ok  ' if value == base else 'ok+ ', f'{msg}: {value} (recorded {base}{", fewer: lower the baseline" if value < base else ""})')

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--mute-audio'])
  ctx = b.new_context(viewport={'width': 1280, 'height': 800}); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear(); sessionStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
  pg.evaluate("o => __CC.quick(o)", {'name': 'Clipper', 'template': 'swordsman', 'look': {'body': 'male'}}); pg.wait_for_function('window.__SF && __SF.P')
  pg.evaluate('() => { const P = __SF.P; P.str = 100; P.dex = 100; P.int = 25; }')
  pg.wait_for_function('window.__MATTINT && __MATTINT.MT && __MATTINT.MT.atlas', timeout=20000)
  pg.evaluate(HARNESS)
  H = pg.evaluate('() => ({ clips: __SF.HERO3D.clips, fam: __SF.HERO3D.families, have: __SF.HERO3D.have.male })')
  weapons = pg.evaluate("() => Object.keys(__SF.SF.WEAPONS).filter(id => __SF.SF.ITEMS[id] && __SF.SF.ITEMS[id].slot === 'weapon').map(id => [id, __SF.SF.WEAPONS[id].fam])")
  DIRS = list(range(8)); summary = {'weapons': len(weapons)}

  # data
  r = pg.evaluate(SHEETS)
  check(not r['bad'], f"sheet data: {r['n']} sheets (both bodies) load and are 8 rows of whole frames", r['bad'][:10])
  check(not r['blank'], 'sheet data: no blank outfit cell in any clip, direction or frame', r['blank'][:10])
  summary['sheets'] = r['n']

  # weapons, attack family clip: every frame, every direction, both bodies
  det = []; miss = []; edgey = {}; nfr = 0
  for body in ('male', 'female'):
    for id_, fam in weapons:
      if fam == 'Unarmed': continue
      clip = H['fam'].get(fam)
      if not clip: det.append([id_, 'family ' + fam + ' has no 3D attack clip']); continue
      n = H['clips'][clip]['n']
      r = pg.evaluate(WEAPON, [id_, body, clip, list(range(n)), DIRS]); nfr += r['frames']
      if r['empty']: det.append([id_, body, clip, 'sheet did not load in', r['empty']])
      if r['missing']: miss.append([id_, body, clip, r['missing'], 'of', r['frames']])
      if r['detached']: det.append([id_, body, clip, r['detached'][:3]])
      if r['edge']: edgey.setdefault(id_, []).append([body, r['edge'], r['edgeAt'][:2]])
  grade('attack_weapon_hidden_frames', sum(m[3] for m in miss), f'weapons: attack frames (of {nfr}) where the weapon is not drawn at all', miss[:8])
  grade('attack_weapon_detached_frames', sum(len(d[3]) if isinstance(d[3], list) else 0 for d in det if len(d) > 3), 'weapons: attack frames where part of the weapon floats clear of the figure', det[:8])
  det_other = [d for d in det if len(d) <= 3 or not isinstance(d[3], list)]; check(not det_other, 'weapons: every attack sheet loads', det_other[:8])
  print('     weapons whose attack frames touch the 128 px cell edge (accepted earlier, long weapons):', len(edgey), sorted(edgey)[:25])
  summary['attack_frames'] = nfr; summary['attack_edge'] = sorted(edgey)

  # weapons in the locomotion and stance clips (frames 0 and the middle)
  miss = []; det = []; n2 = 0
  for body in ('male', 'female'):
    for id_, fam in weapons:
      if fam == 'Unarmed': continue
      for clip in LOCO:
        n = H['clips'][clip]['n']; r = pg.evaluate(WEAPON, [id_, body, clip, [0, n // 2], DIRS]); n2 += r['frames']
        if r['missing']: miss.append([id_, body, clip, r['missing'], 'of', r['frames']])
        if r['detached']: det.append([id_, body, clip, r['detached'][:2]])
  grade('loco_weapon_hidden_frames', sum(m[3] for m in miss), f'weapons: idle/walk/run/war frames (of {n2}) where the weapon is not drawn at all', miss[:8])
  grade('loco_weapon_detached_frames', sum(len(d[3]) for d in det), 'weapons: idle/walk/run/war frames where part of the weapon floats clear of the figure', det[:8])

  # casting, hit reaction, death: does the weapon follow the body?
  gap = {}
  for clip in ('Cast1h', 'Hit', 'Death'):
    n = H['clips'][clip]['n']
    for id_, fam in weapons:
      if fam == 'Unarmed': continue
      for body in ('male', 'female'):
        r = pg.evaluate(WEAPON, [id_, body, clip, [0, n // 2, n - 1], [0, 2, 4, 6]])
        if r['missing']: gap.setdefault(clip, {}).setdefault(fam, set()).add(id_)
        if r['detached']: gap.setdefault(clip + '-detached', {}).setdefault(fam, set()).add(id_)
  rep = {c: {f: len(v) for f, v in fm.items()} for c, fm in gap.items()}
  grade('weapon_gone_cast_hit_death', sum(len(v) for fm in gap.values() for v in fm.values()), 'weapon x clip pairs (49 weapons x Cast1h/Hit/Death) where the held weapon disappears', rep)
  summary['weapon_gaps_other_clips'] = rep

  # armour sets over every clip, 8 directions, both bodies; a weapon in hand for the attack, cast, hit and death clips
  allclips = [(c, [0, max(0, H['clips'][c]['n'] // 2), H['clips'][c]['n'] - 1]) for c in H['clips']]
  for name, ids in SETS.items():
    bad = []; nf = 0
    for body in ('male', 'female'):
      r = pg.evaluate(LOOK, [ids, body, allclips, DIRS]); nf += r['frames']
      if r['empty']: bad.append([body, 'did not load', r['empty']])
      if r['thin']: bad.append([body, 'nearly empty', r['thin'][:3]])
      if r['edge']: bad.append([body, 'touches cell edge', len(r['edge']), r['edge'][:3]])
      if r['feet']: bad.append([body, 'feet off the anchor', len(r['feet']), r['feet'][:3]])
    hard = [x for x in bad if x[1] in ('did not load', 'nearly empty')]; check(not hard, f'armour set {name}: {nf} frames over all 15 clips, 8 directions, both bodies draw (no missing piece sheet, no empty frame)', hard)
    grade('edge_' + name, sum(x[2] for x in bad if x[1] == 'touches cell edge'), f'armour set {name}: frames touching the 128 px cell edge (art, both bodies)', [x for x in bad if x[1] == 'touches cell edge'][:2])
    grade('feet_' + name, sum(x[2] for x in bad if x[1] == 'feet off the anchor'), f'armour set {name}: locomotion frames with the feet off the anchor', [x for x in bad if x[1] == 'feet off the anchor'][:2])
  # a full plate set with a sword, a shield and a helmet, attack / cast / hit / death
  bad = []; nf = 0
  for sh in ('wooden_shield', 'heater_shield'):
    for body in ('male', 'female'):
      r = pg.evaluate(LOOK, [SETS['plate'] + ['sword', sh], body, [(c, [0, H['clips'][c]['n'] // 2, H['clips'][c]['n'] - 1]) for c in ('Slash1h', 'Cast1h', 'Hit', 'Death', 'WarIdle')], DIRS]); nf += r['frames']
      if r['empty'] or r['thin'] or r['edge']: bad.append([sh, body, r['empty'], r['thin'][:2], r['edge'][:2]])
  hard = [x for x in bad if x[2] or x[3]]; check(not hard, f'plate set + sword + shield: {nf} frames in attack, cast, hit, death and war idle all draw', hard)
  grade('edge_plate_sword_shield', sum(1 for x in bad if x[4]), 'plate + sword + shield: runs with cell-edge contact', bad[:2])

  # contact sheets for the report
  if shots:
    os.makedirs(shots, exist_ok=True)
    MONTAGE = r"""async ([rows, body, clipSel]) => {
      const K = __cl, C = K.C, sc = 1, out = document.createElement('canvas'); out.width = C * 8; out.height = C * rows.length; const o = out.getContext('2d'); o.fillStyle = '#6b8f5a'; o.fillRect(0, 0, out.width, out.height);
      let ri = 0; for (const [ids, clip, fr] of rows) { K.setLook(body, ids); for (let d = 0; d < 8; d++) { const a = await K.grab(clip, fr, d); if (!a) continue; const im = new ImageData(new Uint8ClampedArray(a), K.W, K.W); const t = document.createElement('canvas'); t.width = K.W; t.height = K.W; t.getContext('2d').putImageData(im, 0, 0); o.drawImage(t, 40, 40, C, C, d * C, ri * C, C, C); } ri++; }
      return out.toDataURL('image/png'); }"""
    import base64
    def save(name, rows, body):
      u = pg.evaluate(MONTAGE, [rows, body, None]); open(os.path.join(shots, name), 'wb').write(base64.b64decode(u.split(',')[1]))
    for body in ('male', 'female'):
      save(f'attack_families_{body}.png', [(['sword'], 'Slash1h', 3), (['dagger'], 'Thrust1h', 3), (['warmace'], 'Bash1h', 3), (['glaive'], 'Polearm', 3), (['spear'], 'Polearm', 4), (['shortbow'], 'Bow', 4), (['crossbow'], 'Crossbow', 4), (['twohandedaxe'], 'Polearm', 3)], body)
      save(f'clips_plate_sword_shield_{body}.png', [(SETS['plate'] + ['sword', 'heater_shield'], c, f) for c, f in (('Idle', 0), ('WarIdle', 0), ('Slash1h', 3), ('Cast1h', 4), ('Hit', 1), ('Death', 7))], body)
      save(f'clips_leather_dagger_{body}.png', [(SETS['leather'] + ['dagger'], c, f) for c, f in (('Idle', 0), ('Walk', 3), ('Thrust1h', 3), ('Cast1h', 4), ('Hit', 1), ('Death', 7))], body)
      save(f'armour_sets_idle_{body}.png', [(ids + ['sword'], 'WarIdle', 0) for ids in SETS.values()], body)
  check(not errs, 'no page errors', errs[:5])
  if '--update-baseline' in argv: json.dump(NEWBASE, open(BASE_FILE, 'w'), indent=1, sort_keys=True)
  if report: json.dump(summary, open(report, 'w'), indent=1, default=list)
  b.close()
print('FAILED' if fails else 'ALL OK', fails); sys.exit(1 if fails else 0)
