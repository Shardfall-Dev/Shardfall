# Phone memory smoke (docs/qa/PHONE_MEMORY_PASS.md): what is far away is let go, and is back before it is seen.
#   · a wide creature sheet is kept as its painted parts only, a small share of the sheet, and the sheet itself is not held;
#   · a species near the screen but outside it is loaded before it is seen, and never let go while something of it is near;
#   · past the budget the species nobody near needs go, oldest first, with their variants, but for one standing and one dead cell a facing;
#     seen again, they draw the same pixels;
#   · figure sheets nobody near wears go past their limit, never the player's own, and a townsman's come back.
#   · a figure sheet is cut to its paint and draws the same pixels as the whole picture; unpacked ahead for people near the screen;
#     past the budget those unused for a while are closed, and open again;
#   · with the budget full, sheets still in use are not closed and unpacked again without end (the phone stutter of 24 December);
#   · the pictures of mining, chopping and fishing are fetched only when somebody works, and let go afterwards;
# usage: python3 tests/perf/memory.py Shardfall_v0.340.html [/path/to/chrome]
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
path = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
class Quiet(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.dirname(path))); threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
RUN = """async () => { const S = __SF, P = S.P, B = S.BESTIARY, F = B.frame, M = S.BSMEM, out = {}, wait = async f => { for (let i = 0; i < 400; i++) { if (f()) return true; await new Promise(r => setTimeout(r, 25)); } return false; };
  const tick = () => { M.next = 0; S.artNear(); }, live = k => !!(S.BSR[k] && (!B.mask[k] || S.BSM[k]));
  for (const e of S.ents) if (e.kind === 'mon') e.gone = true; P.x = 1000; P.y = 700; S.render();
  const wide = Object.keys(B.box).filter(k => B.src[k] && !k.endsWith('~dead')).slice(0, 12); wide.forEach(k => S.bsLoad(k)); out.loaded = await wait(() => wide.every(live));
  out.share = Math.max(...wide.map(k => { const im = S.BSI[k]; return S.bsBytes(k) / (im.naturalWidth * im.naturalHeight * 4 * (B.mask[k] ? 2 : 1)); })); out.held = wide.filter(k => S.BSI[k] instanceof HTMLImageElement);
  const pic = k => { const c = document.createElement('canvas'); c.width = F.width; c.height = F.height; const g = c.getContext('2d', { willReadFrequently: true }); S.bsBlit(g, k, 0, 3, 5, 0, 0, F.width, F.height); return Array.from(g.getImageData(0, 0, F.width, F.height).data).join(); };
  const a = wide[0], before = pic(a);
  // one creature of the first species just outside the screen; everything else is long unused
  const m = S.spawnMon(a, 0, 0), k0 = S.CAM; let d = 0; while (S.pxOf(P.x + d, P.y)[0] < k0.x + S.LB.width + 300) d += .5; m.x = P.x + d; m.y = P.y; m.speed = 0;
  M.max = 1; for (const k of wide) S.BSU[k] = performance.now() - 1e6; tick(); out.kept = live(a); out.left = wide.slice(1).filter(k => S.bsBytes(k) > 2.5e6 || S.BSL[k] || !S.BSR[k][0].map); out.aliases = Object.keys(S.BALIAS).filter(k => wide.slice(1).includes(S.BALIAS[k]) && S.BSR[k] !== S.BSR[S.BALIAS[k]]);
  { const k = wide.slice(1).find(k => B.mask[k]), L = S.BMOB[k].layout.animations, pose = q => { const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'); S.bsBlit(g, k, 0, 2, q, 0, 0, 160, 160); return c.toDataURL(); }, D = L.death.frames, a = pose(L.walk.frames[3]), d = pose(D[1]);
    out.stub = [a === pose(L.idle.frames[0]), d === pose(D[D.length - 1]), a !== d]; const im = new Image(); im.src = B.src[k]; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 160; c.getContext('2d').drawImage(im, L.idle.frames[0] * 160, 320, 160, 160, 0, 0, 160, 160); out.stub.push(a === c.toDataURL()); }
  S.bsDrop(a); M.max = 1e9; const full = k => !S.BSR[k][0].map && !(S.BSM[k] && S.BSM[k][0].map); await new Promise(r => setTimeout(r, 30)); tick(); out.back = await wait(() => full(a)); out.unseen = !m.pose; out.same = pic(a) === before; m.gone = true;
  // people
  const G = S.lifeTownGeo('abeerdoom'); P.x = G.center.x; P.y = G.center.y + 4; for (let i = 0; i < 30; i++) { S.render(); await new Promise(r => setTimeout(r, 40)); }
  const H = S.H3, n0 = Object.keys(H.img).length, mine = Object.keys(H.img).filter(k => H.mine && k.startsWith(H.mine[0] + '/') && H.mine[1].includes(k.split('/')[1]));
  P.x = 1000; P.y = 700; S.H3FAR.max = 1; S.render(); for (const k in H.use) H.use[k] = performance.now() - 1e6; tick(); const n1 = Object.keys(H.img).length; out.fig = { n0, n1, mine: mine.length, lost: mine.filter(k => !H.img[k]).length };
  S.H3FAR.max = 1e9; P.x = G.center.x; P.y = G.center.y + 4; for (let i = 0; i < 30; i++) { S.render(); tick(); await new Promise(r => setTimeout(r, 40)); } out.fig.n2 = Object.keys(H.img).length;
  // cut figure sheets against the whole pictures, every frame and facing
  { const FG = S.FIG, T = S.HERO3D, ks = [['male', 'piece_plate_chest', 'Idle'], ['female', 'piece_common_hair', 'Walk'], ['male', 'weapon_halberd', 'Polearm'], ['male', 'outfit_common', 'Death'], ['female', 'cape_cape', 'Hit'], ['male', 'helm_plate_helm', 'Ride'], ['male', 'shield_heater_shield', 'Run']].filter(([b, j, c]) => T.have[b][j] && T.have[b][j].includes(c));
    await wait(() => ks.every(k => S.h3Sheet(...k))); let cut = 0, whole = 0; out.cut = [ks.length, []];
    for (const k of ks) { const s = S.h3Sheet(...k), im = new Image(); im.src = s.src; await im.decode(); const h = im.naturalHeight / 8, c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
      for (let d = 0; d < 8; d++) { g.clearRect(0, 0, c.width, h); g.drawImage(im, 0, d * h, c.width, h, 0, 0, c.width, h); const a = new Uint32Array(g.getImageData(0, 0, c.width, h).data.buffer), q = new Uint32Array(S.figPx(s, k[2], d).data.buffer); if (a.length !== q.length || a.some((v, i) => v !== q[i])) out.cut[1].push(k.join('/') + ' ' + d); }
      cut += s.c.width * s.c.height; whole += im.naturalWidth * im.naturalHeight; if (s.im) out.cut[1].push('still holds its picture'); }
    out.cutShare = cut / whole; const max = FG.max, one = S.h3Sheet(...ks[0]), open0 = [...FG.open]; FG.max = 1; for (const s of FG.open) s.t = performance.now() - 1e6; const old = () => open0.filter(s => s.rows && performance.now() - s.t > FG.idle).length; for (let i = 0; i < 80 && old(); i++) { S.BSMEM.next = 0; S.artNear(); await new Promise(r => setTimeout(r, 50)); }
    out.closed = [old(), open0.length, !one.rows && one.ready]; FG.max = max; S.figRow(one, ks[0][2], 0); out.reopened = !!one.rows && FG.px > 0; out.ahead = FG.soon; }
  // the pictures of work (mining, chopping, fishing): only once somebody works, unpacked in the background, let go afterwards
  { const H = S.H3, W = k => /\\/(Mine|Chop|Fish)$/.test(k), at = () => Object.keys(H.img).filter(W), n0 = at().length, opened = () => at().filter(k => H.img[k].rows).length, n = { skill: 'mining', x: Math.floor(P.x) + 1, y: Math.floor(P.y) };
    const t = P.task = { kind: 'gather', label: 'Test', still: true, x0: P.x, y0: P.y, node: n, t0: S.GT, t1: S.GT + 60, pct: 0, done() { } }; const ok = await wait(() => { S.render(); return H.img[H.mine[0] + '/weapon_pickaxe/Mine'] && H.img[H.mine[0] + '/weapon_pickaxe/Mine'].rows && at().every(k => H.img[k].rows); }), mid = at().length, bg = at().every(k => H.img[k].bg === 0);
    if (P.task === t) P.task = null; S.H3FAR.max = 1; for (const k of at()) H.use[k] = performance.now() - 1e6; S.render(); for (const k of at()) H.use[k] = performance.now() - 1e6; tick(); out.work = [n0, ok, mid, bg, at().length]; S.H3FAR.max = 1e9; }
  // over the budget nothing goes round in circles: your own sheets for what you do stay open, however many others are dressed meanwhile (docs/qa/PHONE_STUTTER.md)
  { const FG = S.FIG, H = S.H3, max = FG.max, seen = {}, g = document.createElement('canvas').getContext('2d'); P.x = 1000; P.y = 700; FG.max = 1; const own = c => H.mine[1].filter(j => j && j !== H.spare).map(j => H.img[H.mine[0] + '/' + j + '/' + c]).filter(Boolean);
    let was = new Set(FG.open); out.again = []; for (let i = 0; i < 70; i++) { S.drawFigure3D(g, { look: { body: i % 2 ? 'female' : 'male' }, equip: {} }, 'Idle', 0, 0, 0, 0); for (const s of FG.open) s.t = performance.now() - 1e6; S.render(); tick(); await new Promise(r => setTimeout(r, 60));
      for (const s of FG.open) if (!was.has(s)) seen[s.k] = (seen[s.k] || 0) + 1; was = new Set(FG.open); }
    out.again = Object.entries(seen).filter(([k, n]) => n > 1 && k.startsWith(H.mine[0] + '/')).map(x => x.join(' x')); out.ownOpen = ['Idle', 'Walk', 'Run'].map(c => own(c).length > 3 && own(c).every(s => s.rows)); FG.max = max; }
  return out; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=3, is_mobile=True, has_touch=True); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(path))); pg.wait_for_function('() => window.__CC && window.__SF'); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'town': 'abeerdoom'}); pg.wait_for_timeout(1500)
  lim = pg.evaluate('() => [__SF.BSMEM.max, __SF.H3FAR.max]'); check(lim == [64e6, 600], 'a touch screen has the small budgets', lim)
  r = pg.evaluate(RUN)
  check(r['loaded'] and r['share'] < .45 and not r['held'], f"a wide sheet is kept as its painted parts (at most {r['share']:.0%} of the sheet), the sheet itself is let go", r)
  check(r['ownOpen'] == [True] * 3 and not r['again'], 'over the budget your own standing, walking and running sheets stay open, and none is closed and unpacked over and over', [r['ownOpen'], r['again'][:8]])
  check(r['kept'], 'a species just outside the screen is not let go', r)
  check(not r['left'] and not r['aliases'], 'the species nobody near needs go, with their variants', r)
  check(all(r['stub']), 'one that was let go is still drawn as itself, standing, and a body lying down, until its sheet is back', r)
  check(r['back'] and r['unseen'] and r['same'], 'let go and near again: loaded before it is seen, with the same pixels', r)
  f = r['fig']; check(f['n1'] <= f['mine'] + 90 and f['n1'] < f['n0'] and f['lost'] == 0 and f['mine'] > 10, f"figure sheets nobody near wears go ({f['n0']} to {f['n1']}), never your own", f)
  check(f['n2'] > f['n1'], 'the townspeople have theirs back', f)
  check(r['cut'][0] >= 5 and not r['cut'][1] and r['cutShare'] < .3, f"figure sheets are cut to their paint ({r['cutShare']:.0%} of the sheet) and draw the same pixels", [r['cut'], r['cutShare']])
  check(r['ahead'] > 10, f"most are unpacked in the background ({r['ahead']})", r['ahead'])
  w = r['work']; check(w[0] == 0 and w[1] and 5 <= w[2] <= 14 and w[4] == 0, f"the pictures of work come only when you work ({w[2]} sheets) and go afterwards", w)
  check(r['closed'][0] == 0 and r['closed'][1] > 10 and r['closed'][2] and r['reopened'], f"past the budget the unused ones are closed ({r['closed'][1]} were open), and open again", [r['closed'], r['reopened']])
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('phone memory smoke: ' + ('all passed' if not fails else f'{fails} failed')); sys.exit(1 if fails else 0)
