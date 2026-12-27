# Abeerdoom's urban life (masterplan Stages 5 and 6): the citizens, shift guards and watch, including the full game day stepped in
# real code (the slowest part of the old abeerdoom suite, about 8 minutes, so it runs as its own CI line on a lighter shard):
#   python3 tests/abeerdoom-smoke/life.py Shardfall_v0.92.html [/path/to/chrome]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
args = [a for a in sys.argv[2:] if not a.startswith('--')]; chrome = args[0] if args and not args[0].startswith('/tmp') else '/usr/bin/google-chrome'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:700]))
  if not c: fails.append(msg)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  errs = []

  # 5d. masterplan Stage 5: urban life. 28 citizens (porters, dock workers, a gardener, scullion, groom, market-day citizens) and 8 shift
  # guards live on town life's machinery; the 62 named service NPCs keep their posts; a game day runs with nobody stuck, standing in a
  # building or inside a prop; the cargo run delivers; shifts change; the city is busy at noon and empty of citizens at three in the morning.
  HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
  def life_page(q):   # a page of its own (the game day moves the clock; the court tests below need the day they had); the whole town runs wherever the player is when tiers are off
    pq = b.new_page(viewport={'width': 844, 'height': 390}); pq.on('pageerror', lambda e: errs.append(str(e))); pq.add_init_script(HOLD); pq.goto('file://' + f + q); pq.wait_for_timeout(400)
    pq.evaluate('localStorage.clear()'); pq.reload(); pq.wait_for_timeout(400); pq.evaluate("() => __CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom' })"); pq.wait_for_timeout(700); return pq
  pq = life_page('?adv=off&tiers=off')
  r = pq.evaluate("""() => { const S = __SF, A = S.ABL, ab = S.ents.filter(e => e.kind === 'npc' && e.town === 'abeerdoom'), mine = new Set(A.people.concat(A.guards, S.STOREY_LODGERS)), named = ab.filter(e => !mine.has(e));
    const first = e => e.name.replace(/^(Watchman|Watchwoman) /, '').split(/[ ,]/)[0], clash = [];
    for (const e of mine) { const f = first(e), same = S.ents.filter(o => o.kind === 'npc' && !o.gone && o !== e && (o.name.split(/[ ,]/)[0] === f || o.name.replace(/^(Watchman|Watchwoman) /, '').split(/[ ,]/)[0] === f)); if (same.length) clash.push([e.name, same.map(o => o.name)]); }
    const ids = S.ents.filter(e => !e.gone && e.actorId).map(e => e.actorId);
    return { people: A.people.length, guards: A.guards.length, named: named.length, namedLife: named.filter(e => e.life && e.life.prof && e.role !== 'guard').length, clash, dup: ids.length - new Set(ids).size,
      sched: A.people.filter(e => !S.SIM.validSchedule(e.life.sched)).length, homes: new Set(A.people.map(e => e.life.home.b && e.life.home.b.id)).size, inLife: A.people.concat(A.guards).every(e => S.LIFE.npcs.includes(e)),
      geo: !!S.LIFE.towns.abeerdoom }; }""")
  check(r['people'] == 44 and r['guards'] == 8 and r['named'] >= 62 and r['namedLife'] == 0 and not r['clash'] and r['dup'] == 0 and r['sched'] == 0 and r['homes'] == 44 and r['inLife'] and r['geo'],
        'Abeerdoom has 44 citizens (ten locals of the acceptance follow-up, and six more in Stage 6: a groom and two travellers at the West Gate, three haulers at the mine) with their own homes and 8 shift guards on town life; the 62 named service NPCs have no routine; first names clash with nobody; its geometry is registered with town life', r)
  r = pq.evaluate("""() => { const S = __SF, A = S.ABL, mine = new Set(A.people.concat(A.guards, S.STOREY_LODGERS)), named = S.ents.filter(e => e.kind === 'npc' && e.town === 'abeerdoom' && !mine.has(e) && !e.gone && !(e.rl && e.rl.bard));   /* a travelling bard walks his round (src/roadlife.js) */
    const before = named.map(e => [e.x, e.y]); for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; S.P.stepBudget = 1e9;
    const sec = S.WS.clock.secondsPerHour(), B = Object.values(S.AB.b), inB = (x, y) => !!S.storeyOf(x, y) || B.some(b => x > b.x + .2 && x < b.x + b.w - .2 && y > b.y + .2 && y < b.y + b.h - .2);
    const quiet = { stroll: 1, dock: 1, tend: 1, serve: 1, haul: 1, patrol: 1 }; const viol = [], stuck = [], hist = new Map(), seen = { st: new Set() }; let noon = null, night = null; const outdoors = () => A.people.filter(e => !inB(e.x, e.y)).length;
    S.WS.clock.setHour(S.GT, 5.5); let tick = 0;
    for (let t = 0; t < 24 * sec; t += .05) { S.update(.05); tick++;
      if (tick % Math.round(sec * .25 / .05) !== 0) continue; const h = S.hourOfDay();
      if (noon === null && h >= 12) noon = outdoors(); if (night === null && h >= 3 && h < 5) night = outdoors();
      for (const e of A.people.concat(A.guards)) { if (e.gone) continue; const k = e.name, last = hist.get(k), moved = !last || Math.hypot(last.x - e.x, last.y - e.y) > .3;
        hist.set(k, { x: e.x, y: e.y, n: (moved || e.life.doing !== 'walk') ? 0 : last.n + 1 }); if (!moved && e.life.doing === 'walk' && hist.get(k).n >= 4) stuck.push([k, Math.round(e.x), Math.round(e.y), h.toFixed(1)]);
        if (quiet[e.life.doing] && inB(e.x, e.y)) viol.push([k, e.life.doing, Math.round(e.x), Math.round(e.y)]); if (!S.canStand(e, e.x, e.y)) viol.push([k, 'collider', Math.round(e.x), Math.round(e.y)]); }
      for (const g of A.guards) seen.st.add(g.life.st); }
    const moved = named.filter((e, i) => Math.hypot(e.x - before[i][0], e.y - before[i][1]) > 1.5).map(e => e.name);
    return { events: A.events, stock: A.stock, noon, night, viol: viol.slice(0, 6), nviol: viol.length, stuck: stuck.slice(0, 6), nstuck: stuck.length, moved, states: [...seen.st] }; }""")
  check(r['nviol'] == 0 and r['nstuck'] == 0, 'a full game day: no citizen or guard is stuck, stands inside a building or inside a prop collider', r)
  check(r['events']['hauls'] > 20 and r['events']['drops'] > 20 and r['stock']['market'] == r['events']['drops'] and r['events']['handovers'] >= 4 and {'on', 'off'} <= set(r['states']),
        f"the cargo run reached the market drop {r['events']['drops']} times and the guards changed shift {r['events']['handovers']} times", r)
  check(r['noon'] is not None and r['noon'] >= 14 and r['night'] == 0 and not r['moved'], f"the city is busy at noon ({r['noon']} citizens out of doors) and quiet at night ({r['night']}); every named NPC is still at their post", r)
  pq.close(); pt = life_page('?adv=off')   # with tiers on (the real game) a far citizen is placed by the schedule when it wakes: the same rule as after a load
  r = pt.evaluate("""() => { const S = __SF, A = S.ABL, B = Object.values(S.AB.b), inB = (x, y) => !!S.storeyOf(x, y) || B.some(b => x > b.x + .2 && x < b.x + b.w - .2 && y > b.y + .2 && y < b.y + b.h - .2), out = {};
    for (const h of [3, 8, 12, 15.5, 20, 21.5]) { S.WS.clock.setHour(S.GT, h); for (const e of A.people) S.lifeResume(e); out[h] = A.people.filter(e => !inB(e.x, e.y)).length; }
    const spots = new Set(); S.WS.clock.setHour(S.GT, 12); for (const e of A.people) { S.lifeResume(e); spots.add(Math.round(e.x / 4) + ',' + Math.round(e.y / 4)); } out.spread = spots.size; return out; }""")
  check(r['3'] == 0 and r['12'] >= 14 and r['8'] >= 10 and r['20'] >= 14 and r['21.5'] <= 36 and r['spread'] >= 10, f"by the clock: citizens out of doors {r['3']} at 03:00, {r['8']} at 08:00, {r['12']} at noon, {r['15.5']} in the afternoon, {r['20']} at 20:00 (evenings at the inn last until a quarter past nine), {r['21.5']} at 21:30, spread over {r['spread']} blocks", r)
  pt.close()
  # 5e. masterplan Stage 6: the whole city is in the watch's jurisdiction (the old 60 m circle left the West Gate, the King's Mine and the East Gate outside the law), the 17
  # named posts and four new wardens (West Gate, Mine Road) hold their posts and fight, "Guards!" brings the watch for a criminal in sight, the cemetery stays unguarded
  pq = life_page('?adv=off&tiers=off')
  r = pq.evaluate("""() => { const S = __SF, A = S.ABL, out = {}, G = S.LIFE.towns.abeerdoom;
    out.fixed = A.fixed.length; out.fixedFight = A.fixed.every(e => e.life.fixed && e.npcFight && e.npcFight.fights && S.LIFE.npcs.includes(e)); out.hasJur = typeof G.jur === 'function';
    out.reg = { west: S.lawRegion(288, 1112), mine: S.lawRegion(592, 856), east: S.lawRegion(620, 990), castle: S.lawRegion(330, 950), sq: S.lawRegion(414, 1050), grave: S.lawRegion(320, 840), wild: S.lawRegion(150, 900) };
    const named = n => S.ents.find(e => e.kind === 'npc' && e.name.startsWith(n)); out.wardens = ['Gatewarden Cadoc', 'Gatewarden Hesper', 'Mine-warden Torvald', 'Mine-warden Ysolde'].map(n => { const e = named(n); return e && [Math.round(e.x), Math.round(e.y), !!(e.life && e.life.fixed)]; });
    return out; }""")
  check(r['fixed'] >= 21 and r['fixedFight'] and r['hasJur'], f"{r['fixed']} standing guards (the 17 named posts and 4 new wardens) fight on town life", r)
  check(r['reg']['west'] == 'abeerdoom' and r['reg']['mine'] == 'abeerdoom' and r['reg']['east'] == 'abeerdoom' and r['reg']['castle'] == 'abeerdoom' and r['reg']['sq'] == 'abeerdoom' and r['reg']['grave'] == 'wild' and r['reg']['wild'] == 'wild',
        'the law covers the West Gate, the King\'s Mine, the East Gate, the castle and the square; the cemetery and the Crownlands stay outside it', r['reg'])
  check(all(w and w[2] for w in r['wardens']), 'four wardens stand at the West Gate and on Mine Road', r['wardens'])
  # a criminal in the West Gate yard and one at the mine each draw guards (the player is the offender; a grey player is a lawful target)
  for label, (px, py) in (('the West Gate yard', (292.5, 1114.5)), ('the King\'s Mine yard', (582.5, 855.5)), ('the far East Gate', (620.5, 992.5)), ('the Great Hall steps', (300.5, 975.5))):
    r = pq.evaluate("""([px, py]) => { const S = __SF, P = S.P, A = S.ABL; P.x = px; P.y = py; P.hidden = false; S.P.hp = S.SF.maxHp(P) * 100; for (const g of S.LIFE.npcs) if (g.role === 'guard') g.foe = null;
      const vic = S.ents.find(e => e.kind === 'npc' && e.life && e.life.prof === 'citizen'); vic.x = px + 1.2; vic.y = py; S.lawCrime(P, vic, 'attack'); const n0 = S.notoOf(P);
      let hit = null; for (let t = 0; t < 40 && !hit; t += .1) { S.update(.1); const g = S.LIFE.npcs.find(g => g.role === 'guard' && g.foe === P); if (g) hit = [g.name, Math.round(Math.hypot(g.x - px, g.y - py)), t.toFixed(1)]; }
      return { noto: n0, hit, region: S.lawRegion(px, py) }; }""", [px, py])
    check(r['noto'] == 'criminal' and r['region'] == 'abeerdoom' and r['hit'] is not None, f"a crime at {label} brings the watch after the offender ({r['hit']})", r)
  # 5f. (owner, 2026-12-27) a guard who answers from far down a street comes all the way; he used to give up at once from over 24 m
  r = pq.evaluate("""() => { const S = __SF, P = S.P, J = S.LIFE.towns.abeerdoom, G = S.LIFE.npcs.filter(g => g.npcFight && g.npcFight.fights && g.life.town === 'abeerdoom' && g.life.fixed), D = (g, x, y) => Math.hypot(g.x - x, g.y - y); let best = null;
    for (let x = J.center.x - 170; x < J.center.x + 230; x += 4) for (let y = J.center.y - 170; y < J.center.y + 170; y += 4) { const X = Math.floor(x) + .5, Y = Math.floor(y) + .5; if (S.lawRegion(X, Y) !== 'abeerdoom' || !S.canStand(P, X, Y)) continue;
      const near = Math.min(...G.map(g => D(g, X, Y))); if (near < 32 || near <= (best ? best.d : 0)) continue; const g = G.find(g => D(g, X, Y) < 100 && S.ablClearLine(g, { x: X, y: Y })); if (g) best = { x: X, y: Y, d: near }; }
    if (!best) return { best }; for (const g of S.LIFE.npcs) if (g.role === 'guard') { g.foe = null; g.hp = g.max; }
    P.x = best.x; P.y = best.y; P.hidden = false; P.hp = S.SF.maxHp(P) * 100; S.lawCrime(P, null, 'attack'); S.npcCallGuards(P, P); const c = S.LIFE.npcs.filter(g => g.foe === P), from = c.map(g => Math.round(D(g, P.x, P.y))); let t = 0, close = 1e9;
    for (; t < 90 && close > 3; t += .1) { S.update(.1); P.x = best.x; P.y = best.y; P.hp = S.SF.maxHp(P) * 100; if (S.notoOf(P) === 'innocent') S.lawCrime(P, null, 'attack'); close = Math.min(...c.map(g => g.foe === P ? D(g, P.x, P.y) : 1e9)); }
    return { best, from, t: +t.toFixed(1), close }; }""")
  check(r['best'] and r['from'] and min(r['from']) > 30 and r['close'] <= 3, f"guards called from {r.get('from')} m off come all the way ({r.get('t')} s)", r)
  r = pq.evaluate("""() => { const S = __SF, P = S.P; const n0 = S.LAWF.cries || 0; P.x = 288.5; P.y = 1120; for (const g of S.LIFE.npcs) g.foe = null; S.lawCallOut(); return { cries: (S.LAWF.cries || 0) - n0, log: S.LOG.slice(-1)[0] && (S.LOG.slice(-1)[0].t || S.LOG.slice(-1)[0]) }; }""")
  check(r['cries'] == 0, 'saying "Guards!" with no criminal in sight summons nobody', r)
  pq.close()
  check(not errs, "no page errors", errs[:3])
  b.close()
print('ALL PASSED' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
