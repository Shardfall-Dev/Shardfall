# QA #506 QA-025 / QA-026 in the built game (offline): where treasure maps point and where dug chests stand.
# Maps point only at ground that keeps the rules and joins the walkable world (the seeds the sweep found on sealed cliff plateaus
# now point elsewhere); a dug chest restored onto water or a stair comes ashore close by; a house is not raised over a dug chest; a decoded map
# whose spot your house now covers points at the nearest open spot when you come to dig.
# usage: python3 tests/world-smoke/treasure_spots.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_context(viewport={'width': 844, 'height': 390}).new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD); pg.goto('file://' + f); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)

  # 1. the seeds the sweep found on sealed plateaus and an islet (tools/qa/treasure_sweep.ts 100000 506 before the fix) point elsewhere;
  #    the same spots the server picks (tests/server/unit/treasure-spots.test.ts holds the server's side)
  r = pg.evaluate("""() => { const sealed = { 883410366: [1382, 225], 693137432: [1968, 1131], 800081842: [1899, 1302], 247676682: [1930, 1204], 962244912: [2090, 1215] };
    const out = {}; for (const [seed, old] of Object.entries(sealed)) { const s = tmapSpot(+seed); out[seed] = { s, fault: s ? tmapFault(s.x, s.y) : 'none', moved: !s || s.x !== old[0] || s.y !== old[1] }; } return out; }""")
  check(all(v['s'] and v['fault'] == '' and v['moved'] for v in r.values()), 'maps that pointed at sealed plateaus now point at open, walkable ground', r)

  # 2. 2,000 maps from the game's own maker, seeded: every one keeps the rules
  r = pg.evaluate("""() => { const S = __SF; let a = 50601; S.setRng(() => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
    const bad = []; for (let i = 0; i < 2000; i++) { const it = S.newTreasureMap(1 + i % 5); const why = it ? tmapFault(it.tx, it.ty) : 'none'; if (why) bad.push([it && it.seed, why]); }
    S.setRng(null); return { bad: bad.slice(0, 5), n: bad.length }; }""")
  check(r['n'] == 0, '2,000 seeded maps all point at a spot that keeps the rules', r)

  # (a world with no spot at all: the algorithm is the server's treasure.ts mapSpot, tested on small worlds in
  #  tests/server/unit/treasure-spots.test.ts; the game's own functions cannot be stubbed from a page)

  # 4. a dug chest saved where the world is now water (or a stair) comes ashore close by on load, with its trap; one on good ground stays
  r = pg.evaluate("""() => { const S = __SF, T = S.T, W = S.GW;
    let water = null; for (let y = 600; y < 800 && !water; y++) for (let x = 850; x < 1050 && !water; x++) if (S.tAt(x, y) === T.WA && [1, 2, 3].some(d => !tmapFault(x + d, y))) water = [x, y];
    const st = S.STAIRS.find(o => !S.levelAt(Math.floor(o.x), Math.floor(o.y)) && !S.protAt(o.x, o.y)), stair = [Math.floor(st.x), Math.floor(st.y)];
    const good = tmapSpot(7); const tileStair = S.tAt(stair[0], stair[1]);
    for (const [x, y] of [water, stair, [good.x, good.y]]) S.CHESTS.delete(y * W + x);
    treasureLoad({ tchests: [{ x: water[0], y: water[1], tier: 1, lvl: 1, under: T.WA, trap: 30 }, { x: stair[0], y: stair[1], tier: 1, lvl: 2, under: tileStair, trap: 45 }, { x: good.x, y: good.y, tier: 2, lvl: 4, under: S.tAt(good.x, good.y), trap: 75 }] }, []);
    const got = [...S.CHESTS.values()].filter(c => c.treasure).map(c => ({ x: c.x, y: c.y, lvl: c.treasure, trap: c.trap, tile: S.tAt(c.x, c.y) === T.CH }));
    const by = l => got.find(c => c.lvl === l);
    return { water, stair, good, got, waterStill: S.tAt(water[0], water[1]) === T.WA, stairStill: S.tAt(stair[0], stair[1]) === tileStair,
      near1: by(1) && Math.hypot(by(1).x - water[0], by(1).y - water[1]) < 10, near2: by(2) && Math.hypot(by(2).x - stair[0], by(2).y - stair[1]) < 10,
      kept4: by(4) && by(4).x === good.x && by(4).y === good.y, faults: [...S.CHESTS.values()].filter(c => c.treasure).filter(c => c.under === T.WA || S.STAIRS.some(o => Math.floor(o.x) === c.x && Math.floor(o.y) === c.y)).map(c => [c.x, c.y]) }; }""")
  check(r['near1'] and r['near2'] and r['kept4'] and r['waterStill'] and r['stairStill'] and all(c['tile'] for c in r['got']) and not r['faults'],
        'restored chests on water or a stair come ashore close by (the stair stays a stair); a good one stays put', r)
  check(any(c['lvl'] == 2 and c['trap'] == 45 for c in r['got']), 'a moved chest keeps its trap', r['got'])

  # 5. your house is not raised over a dug chest
  r = pg.evaluate("""() => { const S = __SF; hoMask(); let at = null;
    for (let y = 820; y < S.GH - 30 && !at; y += 9) for (let x = 920; x < S.GW - 30 && !at; x += 11) if (hoCheck('cottage_timber', x, y, 'S', true).ok) at = { x, y };
    const before = hoCheck('cottage_timber', at.x, at.y, 'S', true).ok, k = (at.y + 2) * S.GW + at.x + 2;
    S.CHESTS.set(k, { x: at.x + 2, y: at.y + 2, tier: 1, open: false, refill: 0, treasure: 1, under: S.tAt(at.x + 2, at.y + 2), trap: 30, trapSeen: false });
    const after = hoCheck('cottage_timber', at.x, at.y, 'S', true); S.CHESTS.delete(k); return { at, before, after: after.ok, msg: after.msg }; }""")
  check(r['before'] and not r['after'], 'the rod refuses a house over a dug treasure chest', r)

  # 6. a decoded map whose spot your house now covers: digging re-points it to the nearest open spot and pins it; nothing is dug
  r = pg.evaluate("""() => { const S = __SF, P = S.P; let at = null;
    for (let y = 840; y < S.GH - 30 && !at; y += 9) for (let x = 960; x < S.GW - 30 && !at; x += 11) if (hoCheck('cottage_timber', x, y, 'S', true).ok) at = { x, y };
    const h = { id: 'qa-house', plan: 'cottage_timber', x: at.x, y: at.y, side: 'S' }; HO.list.push(h);
    const sx = at.x + 2, sy = at.y + 2; const it = S.SF.newItem('tmap', 1, { level: 2, seed: 99, tx: sx, ty: sy, decoded: true }); P.pack.items.push(it);
    if (!S.SF.count(P.pack, 'pickaxe')) P.pack.items.push(S.SF.newItem('pickaxe', 1)); P.x = sx + .5; P.y = sy + 1.5; P.task = null;
    const fault = tmapFault(sx, sy); digUse(); const res = { fault, tx: it.tx, ty: it.ty, task: P.task && P.task.kind, dug: !!it.dug, newFault: tmapFault(it.tx, it.ty),
      pin: (P.cx.pins || []).filter(p => p.k === 'tmap:' + it.uid).map(p => [p.x, p.y]), chest: S.CHESTS.has(sy * S.GW + sx), d: Math.hypot(it.tx - sx, it.ty - sy) };
    HO.list.splice(HO.list.indexOf(h), 1); P.pack.items.splice(P.pack.items.indexOf(it), 1); return res; }""")
  check(r['fault'] == 'house' and not r['task'] and not r['dug'] and not r['chest'] and r['newFault'] == '' and r['d'] < 20 and r['pin'] == [[r['tx'], r['ty']]],
        'a map under your house points at the nearest open spot (pinned), and nothing is dug in the house', r)

  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
