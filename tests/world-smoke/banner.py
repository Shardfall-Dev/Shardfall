# The banner war's places in the built game (BW-02, src/banner.js, docs/design/BANNER_WAR.md §6), Playwright + Chrome: the two
# strongholds (Oathwatch for the Crown's Oath, Scarlet Spire for the Scarlet Pact) stand in the wild land far outside the starter
# grounds, each walled with a gate one can walk through to its banner stone and standard plinth, no spawner's centre inside its walls,
# not on town ground; a standard on a pedestal by the shrines of Mynoc, Vespar, Brackenwold and Moonglen (never Abeerdoom), each one
# can walk round; the stone answers offline that the war is fought online; the world map names both forts; and nothing throws.
# usage: python3 tests/world-smoke/banner.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J = lambda js: pg.evaluate(js)
  x = J("() => __SF.bwExport()")
  check(sorted(s['side'] for s in x['stones']) == ['oath', 'pact'] and len(x['plinths']) == 2, 'one banner stone and one standard plinth for each side', x)
  check(sorted(f['n'] for f in x['forts']) == ['Oathwatch', 'Scarlet Spire'], 'two strongholds: Oathwatch and Scarlet Spire', x['forts'])
  check(sorted(p_['town'] for p_ in x['pedestals']) == ['moonglen', 'mynoc', 'skara', 'vespar'], 'four town standards, none in Abeerdoom or on the old starter island', x['pedestals'])

  r = J("""() => { const S = __SF, G = ['gate_east', 'gate_west', 'gate_north'].map(k => S.AB_PLAN.anchors[k]), out = [];
    for (const f of S.BW.forts) {
      const gate = Math.round(Math.min(...G.map(g => Math.hypot(f.cx - g[0], f.cy - g[1])))), prot = []; for (let y = f.y0; y <= f.y1; y++) for (let x = f.x0; x <= f.x1; x++) if (S.protAt(x, y)) prot.push([x, y]);
      const inside = S.SPAWNS.filter(s => s.x > f.x0 && s.x < f.x1 + 1 && s.y > f.y0 && s.y < f.y1 + 1).map(s => s.type);
      const st = S.BW.stones.find(s => s.side === f.side), pl = S.BW.plinths.find(s => s.side === f.side);
      // walk in: a 4-way flood over tiles a player can stand on, from 8 m outside the gate to beside the stone and the plinth
      const ok = (x, y) => S.canStand(S.P, x + .5, y + .5), start = [Math.floor(f.gate[0]), Math.floor(f.gate[1]) + 8], seen = new Set([start + '']), q = [start];
      while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (seen.has(k) || nx < f.x0 - 10 || nx > f.x1 + 10 || ny < f.y0 - 10 || ny > f.y1 + 12 || !ok(nx, ny)) continue; seen.add(k); q.push([nx, ny]); } }
      const near = p => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (seen.has((Math.floor(p.x) + dx) + ',' + (Math.floor(p.y) + dy))) return true; return false; };
      out.push({ n: f.n, gate, prot: prot.length, inside, stone: near(st), plinth: near(pl), stoneIn: st.x > f.x0 && st.x < f.x1 && st.y > f.y0 && st.y < f.y1 }); }
    return out; }""")
  for o in r:
    check(o['gate'] > 350, f"{o['n']} is {o['gate']} m from Abeerdoom's nearest gate, outside the starter grounds (350 m)", o)
    check(o['prot'] == 0, f"{o['n']} is not on town ground: no town guard keeps it", o)
    check(not o['inside'], f"{o['n']}: no spawner's centre inside its walls (no older spawner moved)", o['inside'])
    check(o['stoneIn'] and o['stone'] and o['plinth'], f"{o['n']}: through the gate on foot to the banner stone and the standard plinth", o)

  q = J("""() => __SF.BW.pedestals.map(p => { const S = __SF; let ring = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; if (S.canStand(S.P, p.x + Math.cos(a) * 1.4, p.y + Math.sin(a) * 1.4)) ring++; }
    const sh = S.SHRINES.find(s => s.id === p.town); return { town: p.town, ring, d: Math.round(Math.hypot(p.x - sh.x, p.y - sh.y)), prot: S.protAt(Math.floor(p.x), Math.floor(p.y)), blocked: !S.canStand(S.P, p.x, p.y) }; })""")
  for o in q: check(o['ring'] >= 14 and o['d'] <= 16 and o['prot'] and o['blocked'], f"the standard of {o['town']}: by the shrine ({o['d']} m), in town, solid, one can walk round it", o)

  # the stone answers offline; the map names both forts
  m = J("""() => { const S = __SF, st = S.BW.stones[0]; S.P.x = st.x; S.P.y = st.y + 1.6; const n = S.LOG.length; S.interact(); const said = JSON.stringify(S.LOG.slice(n));
    return { said, labels: S.ANN.labels.filter(l => l.n === 'Oathwatch' || l.n === 'Scarlet Spire').length }; }""")
  check('fought online' in m['said'], 'offline, the banner stone says the war is fought online', m)
  check(m['labels'] == 2, 'the world map names Oathwatch and Scarlet Spire', m)
  # BW-08b, online: the traps the server says this character sees are drawn, and the Side traps window offers Set and Disarm
  t = J("""() => { const S = __SF, st = S.BW.stones[0]; S.P.x = st.x + 4; S.P.y = st.y + 1; const o = { bannerOn: true, banner: { side: st.side } }; S.owStdOnw(o);
    S.owTrapNews({ k: 'btraps', list: [{ id: 3, kind: 'saw', side: st.side, x: st.x + 4.5, y: st.y + 1, sect: 0, mine: true }, { id: 4, kind: 'gas', side: st.side === 'oath' ? 'pact' : 'oath', x: st.x + 5, y: st.y + 2, sect: 0 }, { id: 'x', kind: 'boulder', x: 1, y: 1 }] });
    const r = S.owTrapPanel(), h = r ? r[1] : ''; const out = { drawn: S.BW.traps.length, near: !!S.owTrapNear(1.5), title: r && r[0], take: h.includes('Take up'), disarm: h.includes('Disarm'), set: (h.match(/data-a="bwtrapset"/g) || []).length };
    S.owTrapNews({ k: 'btraps', list: [] }); out.after = S.BW.traps.length; S.owStdOnw(null); return out; }""")
  check(t['drawn'] == 2 and t['after'] == 0, 'online: the traps it is told of are drawn (a malformed one is not), and go when told', t)
  check(t['near'] and t['title'] == 'Side traps' and t['take'] and t['disarm'] and t['set'] == 4, "the Side traps window: take up your side's, disarm the enemy's, set any of the four kinds", t)
  for _ in range(20): pg.evaluate("() => __SF.update(.05)")
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('all banner war world checks passed' if not fails else f'{fails} banner war world check(s) FAILED'); sys.exit(1 if fails else 0)
