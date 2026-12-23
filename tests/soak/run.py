# Long-duration world simulation soak in the built game (Playwright + Chrome, served over HTTP like GitHub Pages).
# Runs the real fixed 50 ms simulation for N game days (default 3; a day is 120 game minutes) while the player is moved between
# towns, camps and the wilds, saves and reloads half way, and samples: simulation step time (mean, p95, worst per game hour),
# draw time, JS heap, actor population, path-search queue and cache, the event log, effects, audio caches, console errors,
# page errors and failed asset requests. Writes a JSON report and fails on unbounded growth, errors or failed requests.
# Since v0.43 (Living World phase 6 step 2) also the spec's long-running world checks (§27): no species dies out or explodes, gold
# does not run away, no adventurer is stuck and no dead townsperson stays dead past their time, the law's records and the event
# bus stay bounded, and creature remains come back through the reload.
# usage: python3 tests/soak/run.py Shardfall_vX.html [--days 3] [--report /tmp/soak.json]
import functools, http.server, json, os, sys, threading, time
from playwright.sync_api import sync_playwright
args = sys.argv[1:]; path = os.path.abspath(args[0]); days = float(args[args.index('--days') + 1]) if '--days' in args else 3.0
report = args[args.index('--report') + 1] if '--report' in args else '/tmp/shardfall-soak.json'
root = os.path.dirname(path)
class Quiet(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=root)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(path))
fails = 0
def check(cond, msg, info=None):
  global fails
  print(('ok   ' if cond else 'FAIL ') + msg + ('' if cond or info is None else '  ' + json.dumps(info)[:500])); fails += 0 if cond else 1

SAMPLE = """() => { const S = __SF, P = S.P; const nav = S.NAV, a = window.SFXA && SFXA.stats;
  return { gt: S.GT, hour: S.hourOfDay ? S.hourOfDay(S.GT) : null, ents: S.ents.length, mons: S.ents.filter(e => e.kind === 'mon' && !e.gone).length, npcs: S.ents.filter(e => e.kind === 'npc' && !e.gone).length,
    corpses: S.ents.filter(e => e.kind === 'corpse' && !e.gone).length, gone: S.ents.filter(e => e.gone).length, fx: S.FX.length, efx: S.EFX ? S.EFX.length : 0, traps: S.TRAPS.length,
    navJobs: nav.jobs.length, navCache: nav.cache.size !== undefined ? nav.cache.size : (nav.cache.map ? nav.cache.map.size : -1), navSearches: nav.searches, navFailed: nav.failed,
    log: S.LOG.length, events: S.WS && S.WS.events ? (S.WS.events.length !== undefined ? S.WS.events.length : -1) : -1, audio: a || null,
    heap: performance.memory ? performance.memory.usedJSHeapSize : null, frameErr: S.FRAME_ERR ? S.FRAME_ERR.n : 0, hp: P.hp, ghost: !!P.ghost }; }"""
WORLD = """() => { const S = __SF, P = S.P, sp = {}; for (const e of S.ents) if (e.kind === 'mon' && !e.gone && e.sp) sp[e.type] = (sp[e.type] || 0) + 1;
  const g = c => c ? SF.count(c, 'gold') : 0; let gold = g(P.pack) + g(P.bank);
  for (const a of S.ADV.list) gold += g(a.pack) + (a.adv.bank || 0);
  for (const e of S.LIFE.npcs) if (!e.gone && Number.isFinite(e.life.gold)) gold += e.life.gold;
  for (const c of S.ents) if (c.kind === 'corpse' && !c.gone && c.cont) gold += g(c.cont);
  const C = S.NPCD.cfg; const late = S.NPCD.dead.filter(e => e.npcDead.back && S.GT - e.npcDead.at > C.back + C.unseen + 5).length;
  const cap = {}; for (const o of S.SPAWNS) cap[o.type] = (cap[o.type] || 0) + Math.max(o.max, o.nightMax || 0);   // v0.94: night-only spawners (the wandering dead) start at 0 by day
  return { sp, cap, gold, late, dead: S.NPCD.dead.length, adv: S.ADV.list.map(a => [a.actorId, Math.round(a.x * 2) / 2, Math.round(a.y * 2) / 2, a.adv.mode, !!a.ghost]),
    advWhy: S.ADV.list.map(a => ({ id: a.actorId, town: a.adv.town, huntAt: Math.round((a.adv.huntAt || 0) - S.GT), x: Math.round(a.x * 10) / 10, y: Math.round(a.y * 10) / 10, mode: a.adv.mode, was: a.adv.was, why: a.adv.why, hp: Math.round(a.hp), nav: a.nav ? [a.nav.state, a.nav.goal && a.nav.goal.name] : null, failN: a.adv.failN, retry: Math.round((a.adv.retryAt || 0) - S.GT), sinceBlow: Math.round(S.GT - (a.lastCombat ?? -1e9)), prep: !!a.adv.prep, tend: !!a.adv.tend, loot: a.adv.lootQ ? [a.adv.lootQ.name, !!a.adv.lootQ.gone] : null, ground: a.adv.ground, sees: a.adv.spot,
      foe: a.foe ? { kind: a.foe.kind, type: a.foe.type || a.foe.name, state: a.foe.state, hp: Math.round(a.foe.hp), d: Math.round(Math.hypot(a.foe.x - a.x, a.foe.y - a.y) * 10) / 10, onMe: a.foe.target === a, prot: !!S.protAt(a.foe.x, a.foe.y) } : null })),
    law: S.LAW.records().length, bus: S.WS.bus.recent().length, remains: S.ents.filter(c => c.kind === 'corpse' && c.mon && !c.gone && c.expires > S.GT).length }; }"""
# run the real simulation for `secs` game seconds in 50 ms steps, timing every step (the browser's own frame loop is paused meanwhile)
RUN = """async ([secs, chunk]) => { const S = __SF; const steps = Math.round(secs / .05), times = []; let done = 0;
  while (done < steps) { const n = Math.min(chunk, steps - done); for (let i = 0; i < n; i++) { const t0 = performance.now(); S.simStep(.05); times.push(performance.now() - t0); } done += n; await new Promise(r => setTimeout(r, 0)); }
  times.sort((a, b) => a - b); const sum = times.reduce((a, b) => a + b, 0); return { steps, mean: sum / steps, p95: times[Math.floor(steps * .95)], p99: times[Math.floor(steps * .99)], max: times[steps - 1] }; }"""
DRAW = """() => { const S = __SF, t = []; for (let i = 0; i < 60; i++) { const t0 = performance.now(); S.render(); t.push(performance.now() - t0); } t.sort((a, b) => a - b); return { mean: t.reduce((a, b) => a + b, 0) / t.length, p95: t[56], max: t[59] }; }"""
PLACES = ["() => { const P = __SF.P; P.x = 92.5; P.y = 304.5; }"]   # Saltmarsh Quay; the others come from the game's own travel places

with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--enable-precise-memory-info', '--js-flags=--expose-gc'])
  ctx = b.new_context(viewport={'width': 1280, 'height': 720}); pg = ctx.new_page()
  errs, failed = [], []
  def watch(pg):
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console.error: ' + m.text) if m.type == 'error' else None)
    pg.on('requestfailed', lambda r: failed.append(r.url + ' ' + str(r.failure)))
    pg.on('response', lambda r: failed.append(r.url + ' HTTP %d' % r.status) if r.status >= 400 else None)
  watch(pg)
  pg.goto(URL); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]'); pg.evaluate("o => __CC.quick(o)", {'name': 'Soak', 'template': 'advanced', 'stats': [45, 10, 25], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]]}); pg.wait_for_function('window.__SF && __SF.P')
  pg.mouse.click(640, 360)   # a first gesture so the audio unlocks and starts loading like a real session
  pg.wait_for_timeout(1500)
  places = pg.evaluate("() => { try { return __SF.navPlaces().filter(p => p && Number.isFinite(p.x)).map(p => ({ name: p.name, x: p.x, y: p.y })).slice(0, 40); } catch (e) { return []; } }")
  print('travel places:', len(places))
  hours = int(round(days * 24)); per_hour = 120 * 60 / 24   # game seconds per in-game hour (a day lasts 120 minutes)
  samples = []; t_start = time.time(); gc = "() => { if (window.gc) gc(); }"
  pg.evaluate(gc); base = pg.evaluate(SAMPLE); samples.append({'h': 0, 's': base})
  for h in range(1, hours + 1):
    if places:   # move between places so different regions spawn, think and path
      pl = places[(h * 7) % len(places)]
      pg.evaluate("(pl) => { const S = __SF, P = S.P; for (let r = 0; r < 8; r++) for (let a = 0; a < 8; a++) { const x = pl.x + Math.cos(a) * r, y = pl.y + Math.sin(a) * r; if (S.canStand(P, x, y)) { P.x = x; P.y = y; return; } } }", pl)
    pg.evaluate("() => { const P = __SF.P; if (P.ghost || P.hp < 30) { P.ghost = false; P.hp = __SF.SF.maxHp(P); } }")   # keep the observer alive: this is a world soak, not a combat test
    st = pg.evaluate(RUN, [per_hour, 400])
    pg.evaluate(gc)   # 2026-12-19: every hour's heap is read after a full collection (it was every 6th hour, so the quarter averages
    #   swung by 100 MB of garbage from one hour to the next and a borderline run failed the growth check on noise)
    s = pg.evaluate(SAMPLE); dr = pg.evaluate(DRAW) if h % 4 == 0 else None
    w = pg.evaluate(WORLD); samples.append({'h': h, 'step': st, 'draw': dr, 's': s, 'w': w})
    print('h%-3d gt=%7.0f ents=%4d mons=%4d npcs=%3d corpses=%3d nav=%d/%s log=%d heap=%.1fMB step mean=%.3f p95=%.3f max=%.1f ms%s' % (h, s['gt'], s['ents'], s['mons'], s['npcs'], s['corpses'], s['navJobs'], s['navCache'], s['log'], (s['heap'] or 0) / 1048576, st['mean'], st['p95'], st['max'], ' draw p95=%.2f' % dr['p95'] if dr else ''), flush=True)
    if h == hours // 2:   # save and reload half way: the world resumes from the save
      size = pg.evaluate("() => { __SF.save(); return localStorage.getItem('shardfall.save.v1').length; }"); before_reload = pg.evaluate(WORLD)
      # the reload opens the game in a new tab and closes the old one: a navigation in the same tab let Chrome keep the old document
      # (back-forward cache) in the same JS heap, ~100 MB more for the whole second half on some runs (CI, 2026-12-19: 219 MB at
      # hour 12 after a collection, 325 MB at hour 18), which read as growth. The save is in localStorage, shared by the context.
      old = pg; pg = ctx.new_page(); watch(pg); old.close()
      pg.goto(URL); pg.wait_for_selector('[data-c=cont]'); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P'); pg.wait_for_timeout(800)
      after_reload = pg.evaluate(WORLD); samples.append({'h': h, 'reload': True, 'saveBytes': size, 's': pg.evaluate(SAMPLE), 'wBefore': before_reload, 'wAfter': after_reload}); print('  reloaded; save %d KB; remains %d -> %d' % (size // 1024, before_reload['remains'], after_reload['remains']))
  # background and foreground: the world waits while hidden, and held input is released
  # (a real hidden tab also stops requestAnimationFrame, which pauses the world; a synthetic event cannot, so only the handlers are checked)
  bg = pg.evaluate("""async () => { const S = __SF; S.JOY.on = true; S.P.sprintOn = false; const t0 = JSON.parse(localStorage.getItem('shardfall.save.v1')).savedAt; await new Promise(r => setTimeout(r, 20));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    const joyAfterHide = S.JOY.on, saved = JSON.parse(localStorage.getItem('shardfall.save.v1')).savedAt > t0;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    S.JOY.on = true; window.dispatchEvent(new Event('blur')); const joyAfterBlur = S.JOY.on; delete document.hidden; return { joyAfterHide, joyAfterBlur, savedOnHide: saved }; }""")
  # the page's own loop for 5 real seconds: frame-to-frame times
  fr = pg.evaluate("""() => new Promise(res => { const t = []; let last = performance.now(); const f = now => { t.push(now - last); last = now; if (t.length < 300) requestAnimationFrame(f); else { t.sort((a, b) => a - b); res({ frames: t.length, mean: t.reduce((a, b) => a + b, 0) / t.length, p95: t[Math.floor(t.length * .95)], max: t[t.length - 1] }); } }; requestAnimationFrame(f); })""")
  pg.evaluate(gc); end = pg.evaluate(SAMPLE); wall = time.time() - t_start
  b.close()

# ---- verdicts
run = [x for x in samples if 'step' in x]
first_q = run[: max(1, len(run) // 4)]; last_q = run[-max(1, len(run) // 4):]
avg = lambda xs, k: sum(x['s'][k] for x in xs) / len(xs)
heap0 = samples[0]['s']['heap']; heaps = [x['s']['heap'] for x in run if x['s']['heap']]
step_mean = sum(x['step']['mean'] for x in run) / len(run); step_p95 = max(x['step']['p95'] for x in run); step_max = max(x['step']['max'] for x in run)
draws = [x['draw'] for x in run if x.get('draw')]
out = {'days': days, 'gameHours': hours, 'wallSeconds': round(wall), 'stepMeanMs': step_mean, 'stepP95WorstHourMs': step_p95, 'stepMaxMs': step_max,
       'drawP95Ms': max(d['p95'] for d in draws) if draws else None, 'frameLoop': fr, 'heapStartMB': heap0 and heap0 / 1048576, 'heapEndMB': end['heap'] and end['heap'] / 1048576,
       'heapFirstQuarterMB': sum(heaps[:len(heaps)//4 or 1]) / (len(heaps)//4 or 1) / 1048576 if heaps else None, 'heapLastQuarterMB': sum(heaps[-(len(heaps)//4 or 1):]) / (len(heaps)//4 or 1) / 1048576 if heaps else None,
       'entsFirstQuarter': avg(first_q, 'ents'), 'entsLastQuarter': avg(last_q, 'ents'), 'navJobsMax': max(x['s']['navJobs'] for x in run), 'navCacheMax': max(x['s']['navCache'] for x in run),
       'logMax': max(x['s']['log'] for x in run), 'fxMax': max(x['s']['fx'] for x in run), 'audioEnd': end['audio'], 'background': bg, 'errors': errs[:20], 'errorCount': len(errs), 'failedRequests': failed[:20], 'samples': samples}
json.dump(out, open(report, 'w'), indent=1)
print(json.dumps({k: v for k, v in out.items() if k != 'samples'}, indent=1))
local = [f for f in failed if f.startswith('http://127.0.0.1')]; external = sorted({f.split('?')[0] for f in failed if not f.startswith('http://127.0.0.1')})
real_errs = [e for e in errs if not (e.startswith('console.error: Failed to load resource') and not local)]
if external: print('note: external requests that failed (network of this machine, not game assets):', external)
check(not real_errs, f'no page or console errors over {hours} game hours', real_errs[:5])
# ---- the world over the long run (§27)
ws = [x['w'] for x in run if x.get('w')]; w0 = ws[0]['sp'] if ws else {}
extinct = {k: min(w['sp'].get(k, 0) for w in ws) for k, n in w0.items() if n >= 5 and min(w['sp'].get(k, 0) for w in ws) < max(1, n * .25)}
cap0 = ws[0].get('cap', {}) if ws else {}   # a species may fill its own spawners (the dead rise from 0 at night) but never pass them
boom = {k: max(w['sp'].get(k, 0) for w in ws) for k, n in w0.items() if max(w['sp'].get(k, 0) for w in ws) > max(n * 1.6 + 10, cap0.get(k, 0))}
check(ws and not extinct and not boom, f'no species dies out or explodes ({len(w0)} species, {sum(w0.values())} creatures at the start)', {'extinct': extinct, 'boom': boom})
golds = [w['gold'] for w in ws]; per_hour = max(b - a for a, b in zip(golds, golds[1:])) if len(golds) > 1 else 0
check(not ws or (golds[-1] - golds[0] <= 2000 * hours and per_hour <= 4000), f'gold does not run away: {golds[0]} at the start, {golds[-1]} at the end, at most +{per_hour} in an hour', golds[:: max(1, len(golds) // 12)])
stuck, stuck_at = set(), {}
for i in range(2, len(ws)):
  for a, b, c in zip(ws[i - 2]['adv'], ws[i - 1]['adv'], ws[i]['adv']):
    if a[0] == b[0] == c[0] and a[1:3] == b[1:3] == c[1:3] and c[3] not in ('town',) and not c[4]: stuck.add(c[0]); stuck_at.setdefault(c[0], i)
check(not stuck, 'no adventurer or outlaw stands in the same spot away from home for two game hours', sorted(stuck))
for k, i in sorted(stuck_at.items()): print('     %s, game hours %d-%d:' % (k, i - 1, i + 1), json.dumps([d for d in ws[i]['advWhy'] if d['id'] == k]))   # what it was doing, to find the cause
check(all(w['late'] == 0 for w in ws), 'no dead townsperson stays dead past their time', [w['late'] for w in ws])
check(max((w['law'] for w in ws), default=0) <= 96 and max((w['bus'] for w in ws), default=0) <= 256, "the law's records and the event bus stay bounded", [max((w['law'] for w in ws), default=0), max((w['bus'] for w in ws), default=0)])
rl = [x for x in samples if x.get('reload')]
check(not rl or rl[0]['wAfter']['remains'] >= rl[0]['wBefore']['remains'] * .9, 'creature remains come back through the reload', rl and [rl[0]['wBefore']['remains'], rl[0]['wAfter']['remains']])
check(not local, 'no failed game asset requests (sounds, music, art)', local[:5])
check(end['frameErr'] == 0, 'no frame-loop errors', end['frameErr'])
check(out['heapLastQuarterMB'] is None or out['heapLastQuarterMB'] < out['heapFirstQuarterMB'] * 1.5 + 20, 'JS heap does not keep growing (last quarter vs first quarter)', [out['heapFirstQuarterMB'], out['heapLastQuarterMB']])
check(out['entsLastQuarter'] < out['entsFirstQuarter'] * 1.3 + 50, 'actor population stays bounded', [out['entsFirstQuarter'], out['entsLastQuarter']])
check(out['navJobsMax'] < 200 and out['navCacheMax'] <= 256, 'path-search queue and cache stay bounded', [out['navJobsMax'], out['navCacheMax']])
check(out['logMax'] <= 400 and out['fxMax'] < 2000, 'message log and effect lists stay bounded', [out['logMax'], out['fxMax']])
check(not bg['joyAfterHide'] and not bg['joyAfterBlur'] and bg['savedOnHide'], 'hiding the game saves and releases held input; so does losing focus', bg)
check(end['audio'] is None or end['audio'].get('lastTake', 0) <= 512, 'audio take memory stays capped', end['audio'])
print(fails and f'{fails} FAILED' or 'ALL PASS'); sys.exit(1 if fails else 0)
