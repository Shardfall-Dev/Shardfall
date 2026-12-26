# Small talk, the rain and longer evenings in the offline game (2026-12-24, src/townlife.js, shared/folktalk.js, docs/design/TOWN_DAYS.md).
# In the built game: when it rains over a town, everyone who strolls, eats or meets in the open goes indoors, moves about there and
# comes out again once it has been dry a while; nobody at work, at a counter or on guard moves for it; you are greeted when you come close
# to someone (never while hidden); a remark at the evening's gathering is answered; the inns are still busy just before nine.
# tiers=off: people far from the player are otherwise not simulated step by step (src/tiers.js).
# usage: python3 tests/world-smoke/town_days.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.347.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
SEED = "S => { let a = 11; S.setRng(() => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
TOOLS = """() => { const S = __SF, P = S.P, F = SF_FOLKTALK; const T = window.__D = {
  run(sec, each) { for (let i = 0, n = Math.round(sec / .05); i < n; i++) { S.update(.05); if (each && i % 10 === 0) each(); } },
  sky(k) { __WX.WX.force = k; },
  at(town, hour) { T.sky('clear'); T.run(1); for (const k in S.LIFE.talk.towns) delete S.LIFE.talk.towns[k]; const sh = S.SHRINES.find(s => s.id === town); P.x = sh.x + .5; P.y = sh.y + 2.5; P.hidden = true; P.stepBudget = 1e9; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12;
    S.WS.clock.setHour(S.GT, hour); for (const e of S.LIFE.npcs) if (!e.gone && e.life.prof !== 'trader' && !e.life.escort) S.lifeResume(e); T.run(10); },
  town(t) { return S.LIFE.npcs.filter(e => !e.gone && !e.downed && e.life.town === t && e.life.sched && e.life.prof !== 'guard' && e.life.prof !== 'trader'); },
  inside(e) { return !!S.insideBuild(e.x, e.y); } }; }"""
RAIN = """([town, hour]) => { const S = __SF, T = __D; T.at(town, hour); const L = T.town(town), acts = SF_FOLKTALK.RAIN_OUT;
  const open = L.filter(e => e.life.goal && acts[e.life.goal.act] && !T.inside(e)), rest = L.filter(e => !open.includes(e) && !(e.life.goal && acts[e.life.goal.act])).map(e => [e, e.life.goal && e.life.goal.key]);
  const h0 = S.WS.clock.hourAt(S.GT); T.sky('rain'); T.run(150);
  const st = new Map(open.map(e => [e, { x: e.x, y: e.y, path: 0, busy: 0 }]));
  T.run(75, () => { for (const [e, s] of st) { s.path += Math.hypot(e.x - s.x, e.y - s.y); s.x = e.x; s.y = e.y; if (e.seated) s.busy++; } });
  const wet = open.filter(e => !T.inside(e)).map(e => e.name + ' ' + e.life.doing + ' ' + (e.life.goal && e.life.goal.key) + (e.nav ? ' ' + e.nav.state : ''));
  const still = [...st].filter(([e, s]) => s.path < .4 && !s.busy).map(([e]) => e.name), bad = open.filter(e => !e.seated && !S.canStand({ kind: 'npc' }, e.x, e.y)).map(e => e.name);
  const moved = rest.filter(([e, k]) => e.life.goal && e.life.goal.key === 'social@roof' && !acts[(S.SIM.scheduleAt(e.life.sched, S.WS.clock.hourAt(S.GT)) || {}).act]).map(([e]) => e.name);
  T.sky('clear'); T.run(60); const early = open.filter(e => e.life.goal && e.life.goal.key === 'social@roof').length;
  T.run(80); const late = open.filter(e => e.life.goal && e.life.goal.key === 'social@roof').map(e => e.name);
  return { open: open.length, wet, still, bad, moved, early, late }; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?adv=off&tiers=off'); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400); pg.evaluate('(' + SEED + ')(__SF)')
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300); pg.evaluate(TOOLS)
  # least: enough people outdoors for the shares below to mean something. Who has just sat down inside at 19.4h moves by one or two with any new spawner (shared random stream)
  for town, hour, least in [('abeerdoom', 14.5, 20), ('mynoc', 9, 2), ('abeerdoom', 19.4, 12)]:
    r = pg.evaluate(RAIN, [town, hour]); n = r['open']
    check(n >= least, f'{town} at {hour:g}h: {n} people out in the open when the rain begins', r)
    check(len(r['wet']) <= .15 * n + .5, f"  after four minutes of rain {n - len(r['wet'])} of {n} are under a roof", r['wet'])
    check(len(r['still']) <= .2 * n + .5, f"  and they move about or sit there ({len(r['still'])} still)", r['still'])
    check(not r['bad'], '  nobody stands in the furniture', r['bad'])
    check(not r['moved'], '  nobody left their work for the rain', r['moved'])
    check(r['early'] >= .7 * n, f"  a minute of dry sky brings nobody out yet ({r['early']} still in)", r['early'])
    check(not r['late'], '  and after two they take up the day again', r['late'])
  r = pg.evaluate("""() => { const S = __SF, T = __D, P = S.P; T.at('abeerdoom', 14.5); const all = new Set(SF_FOLKTALK.all()), said = new Set(), g = () => S.LIFE.talk.stats.greets;
    const e = T.town('abeerdoom').find(e => e.life.goal && e.life.goal.act === 'stroll' && e.life.doing === 'stroll'); const by = () => { P.x = e.x + 1.5; P.y = e.y; if (e.say) said.add(e.say.t); };
    e.life.greetNext = 0; const g0 = g(); T.run(20, by); const hidden = g() - g0; said.clear(); P.hidden = false; e.life.greetNext = 0; T.run(45, by); const seen = g() - g0 - hidden; P.hidden = true;
    return { hidden, seen, said: [...said], known: [...said].filter(t => all.has(t)).length }; }""")
  check(r['hidden'] == 0 and r['seen'] >= 1 and r['known'] >= 1, 'someone out strolling greets you when you come close, and never while you are hidden', r)
  r = pg.evaluate("""() => { const S = __SF, T = __D, P = S.P; T.at('vespar', 20.6); const L = T.town('vespar'), inn = L.filter(e => T.inside(e) && e.life.goal && e.life.goal.act === 'social'); if (!inn.length) return { inn: 0 };
    const x0 = S.LIFE.talk.stats.exchanges, all = new Set(SF_FOLKTALK.all()), lines = []; P.x = inn[0].x; P.y = inn[0].y; const seen = new Map();
    T.run(120, () => { for (const e of L) if (e.say && e.say.until > S.GT && seen.get(e) !== e.say) { seen.set(e, e.say); lines.push(e.say.t); } });
    return { inn: inn.length, exchanges: S.LIFE.talk.stats.exchanges - x0, lines, fit: lines.filter(t => all.has(t)).length }; }""")
  check(r['inn'] >= 6, f"Vespar's hall is still busy at half past eight ({r['inn']} people)", r)
  check(r.get('exchanges', 0) >= 1 and r['fit'] >= 3, f"they talk to each other there ({r.get('exchanges')} remarks answered in two minutes)", r)
  check(not errs, 'no page errors', errs[:3]); b.close()
print('town-days:', 'all passed' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
