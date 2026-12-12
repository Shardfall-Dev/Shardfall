# SF-QA-003 (docs/qa/CONSOLIDATED_QA_V0106_2026-12-02.md): what happens to a shop when its keeper dies.
# Policy (src/market.js header, src/npcdeath.js header): a shop is a persistent store keyed by its keeper's id. Death drops what the
# keeper wore and a purse onto the body; the shelves and the shop's purse stay in the shop. While the keeper is dead the counter is
# closed (nobody buys from it, sells to it or is quoted its prices), but the shop is still there: its stock keeps restocking from the
# town's stores and the merchant's cargo can still be stored on its shelves when no living keeper in town deals in the good. The
# same keeper comes back to the same shop.
# Cases: the real death keeps the shop; a closed counter is not quoted; production goes on while closed; cargo prefers a living
# keeper, spills over a full shelf, and is stored in a closed shop when nobody living deals in it; the return reopens the same
# shelves; a keeper who is dead at save time is still in the town's market after a reload and once back.
# usage: python3 tests/world-smoke/market_dead_keeper.py Shardfall_v0.116.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.116.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:1500])); fails += 0 if ok else 1
J = lambda pg, js, arg=None: pg.evaluate(js, arg)

# window.__D: the keepers of a town who deal in a good (by id, so the order survives a reload), killing one the real way, bringing it back
HELP = """() => { const S = __SF; window.__D = {
  dealers: (town, id) => (S.mktKeepers()[town] || []).filter(k => S.mktDefs(k).some(d => d.id === id)).sort((a, b) => a.actorId < b.actorId ? -1 : 1),
  def: (k, id) => S.mktDefs(k).find(d => d.id === id),
  tg(k, id) { const d = this.def(k, id); return S.SIM.mktTarget(d.price, d.stack); },
  shelf: (k, id) => S.mktShop(k).s[id],
  set(k, id, n) { const s = S.mktShop(k); s.t = S.GT; s.s[id] = n; },
  kill(k) { S.npcDies(k, null); return !!k.npcDead; },
  back(k) { S.npcdReturn(k, k.home || { x: k.x, y: k.y }); return !k.npcDead; } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off'); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'advanced', 'stats': [45, 10, 25], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]]}); pg.wait_for_timeout(300)
  J(pg, HELP)

  # 1. the real death: the keeper's shelves and purse stay in the shop; only the outfit and a purse of gold go on the body
  r = J(pg, """() => { const D = __D, S = __SF, k = D.dealers('vespar', 'fish')[0]; D.set(k, 'fish', 7); const s = S.mktShop(k), g = s.g, key = k.actorId;
    const dead = D.kill(k), body = S.ents.find(c => c.kind === 'corpse' && c.npcBody === key);
    return { dead, same: S.MKT.shops[key] === s, shelf: s.s.fish, g, g2: s.g, bodyFish: body ? S.SF.count(body.cont, 'fish') : null }; }""")
  check(r['dead'] and r['same'] and r['shelf'] == 7 and r['g2'] == r['g'], "a keeper's death leaves the shop, its shelf (7 fish) and its purse where they are (a persistent store)", r)
  check(r['bodyFish'] == 0, 'the stock is not on the body: only what the keeper wore and a purse are', r)

  # 2. the counter is closed: the town's quotes leave a dead keeper out, as buying already does
  r = J(pg, """() => { const D = __D, S = __SF, k = D.dealers('vespar', 'fish')[0]; D.set(k, 'fish', 0);
    return { dead: !!k.npcDead, quote: S.mktTownPrices('vespar').fish, usual: S.SF.PRICES.fish, closedPrice: S.SIM.mktPrice(S.mktShop(k), D.def(k, 'fish'), S.MKT.cfg) }; }""")
  check(r['dead'] and r['closedPrice'] > r['usual'] and r['quote'] == r['usual'], f"Vespar's only fish dealer (the fishmonger) is dead: the town quote is the usual {r['usual']}, not the closed shop's {r['closedPrice']}", r)

  # 3. the shop still restocks from the town's stores while its keeper is dead (production is not access)
  r = J(pg, """() => { const D = __D, S = __SF, k = D.dealers('vespar', 'fish')[0]; D.set(k, 'fish', 0); S.skipGT(3 * S.WS.clock.secondsPerHour()); S.MKT.at = 0; S.mktTick(); return { dead: !!k.npcDead, shelf: D.shelf(k, 'fish') }; }""")
  check(r['dead'] and r['shelf'] > 0, f"three game hours later the closed shop has restocked ({r['shelf']} fish)", r)

  # 4. the merchant's cargo: nobody living in Vespar deals in fish, so it is stored on the closed shop's shelves, not lost
  r = J(pg, """() => { const D = __D, S = __SF, k = D.dealers('vespar', 'fish')[0]; D.set(k, 'fish', 0); const n = S.mktDeliver('vespar', [S.SF.newItem('fish', 20)]); return { n, shelf: D.shelf(k, 'fish') }; }""")
  check(r['n'] == 20 and abs(r['shelf'] - 20) < 1e-6, 'cargo for a town whose only fish dealer is dead goes onto that shop\'s shelves (20 of 20)', r)

  # 5. the keeper comes back to the same shop and sells what it holds
  r = J(pg, """() => { const D = __D, S = __SF, k = D.dealers('vespar', 'fish')[0], key = k.actorId; const back = D.back(k);
    return { back, sameKey: k.actorId === key, shelf: D.shelf(k, 'fish'), quote: S.mktTownPrices('vespar').fish, own: S.SIM.mktPrice(S.mktShop(k), D.def(k, 'fish'), S.MKT.cfg), listed: (S.mktKeepers().vespar || []).includes(k) }; }""")
  check(r['back'] and r['listed'] and r['shelf'] >= 20 and r['quote'] == r['own'], 'back from the dead: the same keeper, the same shelves, quoted again', r)

  # 6. two dealers, the first dead: cargo goes to the living one first
  r = J(pg, """() => { const D = __D, S = __SF, ks = (S.mktKeepers().skara || []).filter(k => D.def(k, 'arrow')); if (ks.length < 2) return { n: ks.length };   // the order the market lists them in, so the old 'first listed' rule would pick the dead one
    D.set(ks[0], 'arrow', 0); D.set(ks[1], 'arrow', 0); D.kill(ks[0]); const q = S.mktDeliver('skara', [S.SF.newItem('arrow', 20)]);
    return { n: ks.length, q, dead: D.shelf(ks[0], 'arrow'), live: D.shelf(ks[1], 'arrow'), quote: S.mktTownPrices('skara').arrow, liveP: S.SIM.mktPrice(S.mktShop(ks[1]), D.def(ks[1], 'arrow'), S.MKT.cfg) }; }""")
  check(r['n'] == 2 and r['q'] == 20 and r['live'] == 20 and r['dead'] == 0, 'Brackenwold, the first-listed of its two arrow dealers dead: all 20 arrows go to the living one', r)
  check(r.get('quote') == r.get('liveP'), "and Brackenwold's quote is the living dealer's price", r)

  # 7. a full shelf: the rest goes to the next keeper who deals in it, not lost
  r = J(pg, """() => { const D = __D, S = __SF, ks = D.dealers('skara', 'arrow'); for (const k of ks) if (k.npcDead) D.back(k); const tg = D.tg(ks[1], 'arrow'); const live = [ks[0], ks[1]].map(k => !k.npcDead);
    const order = (S.mktKeepers().skara || []).filter(k => ks.includes(k)); const first = order[0], other = order[1]; D.set(first, 'arrow', 2 * tg - 5); D.set(other, 'arrow', 0);
    const q = S.mktDeliver('skara', [S.SF.newItem('arrow', 20)]); return { live, q, first: D.shelf(first, 'arrow'), other: D.shelf(other, 'arrow'), cap: 2 * tg }; }""")
  check(r['live'] == [True, True] and r['q'] == 20 and r['first'] == r['cap'] and r['other'] == 15, 'a shelf with room for 5: 5 go there and the other 15 to the next dealer (20 of 20 delivered)', r)

  # 8. save while a keeper is dead, reload: the shop is still part of the town's market, and is again once the keeper is back
  r = J(pg, """() => { const D = __D, S = __SF, k = D.dealers('vespar', 'fish')[0]; D.set(k, 'fish', 9); D.kill(k); S.save(); return { id: k.actorId, dead: !!k.npcDead }; }""")
  pg.reload(); pg.wait_for_timeout(400); pg.click('[data-c=cont]'); pg.wait_for_timeout(400); J(pg, HELP)
  r2 = J(pg, """id => { const D = __D, S = __SF, k = S.npcdById(id); S.MKT.at = 0; S.mktTick();
    const listed = !!k && (S.mktKeepers().vespar || []).includes(k), dead = !!(k && k.npcDead), shelf = k && S.MKT.shops[id] ? S.MKT.shops[id].s.fish : null;
    const q = S.mktDeliver('vespar', [S.SF.newItem('fish', 4)]); const shelf2 = k && S.MKT.shops[id] ? S.MKT.shops[id].s.fish : null;
    const back = k ? D.back(k) : false; const seller = back && S.mktTownPrices('vespar').fish === S.SIM.mktPrice(S.mktShop(k), D.def(k, 'fish'), S.MKT.cfg);
    return { found: !!k, dead, listed, shelf, q, shelf2, back, listed2: (S.mktKeepers().vespar || []).includes(k), seller }; }""", r['id'])
  check(r['dead'] and r2['found'] and r2['dead'] and r2['shelf'] is not None and r2['shelf'] >= 9, 'reloaded with the keeper still dead: the shop and its 9 fish are kept', {'before': r, 'after': r2})
  check(r2['listed'] and r2['q'] == 4 and r2['shelf2'] >= r2['shelf'] + 4 - 1e-6, "the dead keeper's shop is still in Vespar's market after the reload (cargo stored there, 4 of 4)", r2)
  check(r2['back'] and r2['listed2'] and r2['seller'], 'once back, the keeper sells and is quoted in the same session', r2)
  check(not errs, 'no page errors', errs[:5])
  ctx.close(); b.close()
print('market dead keeper:', 'all passed' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
