# SF-QA-002 (docs/qa/CONSOLIDATED_QA_V0106_2026-12-02.md): an NPC adventurer's shopping is one transaction with the town's
# keepers. What it gets = what the shelves (and an essential's emergency stock) give up = what it pays = what the keepers' purses
# take (less the purse cap's documented sink). Before the fix it paid the quote, got the whole order, and the shop recorded only
# what its shelf held: 40 arrows granted against 10 recorded, 120 gold paid against 30 received.
# Cases: partial stock, one seller, several sellers, a dead seller, every seller dead, rising unit price, not enough gold, two
# shoppers one after another, the purse cap, a town where nobody deals in it (bought from outside, as before), save and reload,
# and ?mkt=off (the old flat way).
# usage: python3 tests/world-smoke/market_purchase.py Shardfall_v0.114.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.114.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:1500])); fails += 0 if ok else 1
def page(b, q='?tiers=off'):
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f + q); pg.wait_for_timeout(400)
  return ctx, pg, errs
def new_char(pg):
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'advanced', 'stats': [45, 10, 25], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]]}); pg.wait_for_timeout(300)
J = lambda pg, js, arg=None: pg.evaluate(js, arg)

# window.__M: set an adventurer up to shop in a town, snapshot both sides, shop once, and report the deltas
HELP = """() => { const S = __SF; window.__M = {
  adv: (i) => S.ADV.list[i],
  dealers: (town, id) => (S.mktKeepers()[town] || []).filter(k => S.mktDefs(k).some(d => d.id === id)),
  /* o: { i, town, style, gold, bank, have: {id: n}, id, stock: [raw per dealer], purse, dead: [dealer index] } */
  setup(o) { const e = S.ADV.list[o.i], A = e.adv; A.town = o.town; A.style = o.style || 'archer'; A.bank = o.bank || 0; A.exp = null;
    e.pack.items = e.pack.items.filter(it => it.id === 'spellbook'); for (const id in o.have || {}) if (o.have[id] > 0) e.pack.items.push(S.SF.newItem(id, o.have[id]));
    if (o.gold) e.pack.items.push(S.SF.newItem('gold', o.gold)); e.pack.ver++;
    const ks = this.dealers(o.town, o.id); ks.forEach((k, j) => { k.npcDead = (o.dead || []).includes(j); k.gone = false; const s = S.mktShop(k); s.t = S.GT; if (o.stock && o.stock[j] !== undefined) s.s[o.id] = o.stock[j]; s.g = o.purse ?? 0; });
    return e; },
  snap(e, town, id) { const ks = this.dealers(town, id); return { have: S.SF.count(e.pack, id), gold: S.SF.count(e.pack, 'gold') + e.adv.bank,
    shelf: ks.map(k => S.mktShop(k).s[id]), purse: ks.map(k => S.mktShop(k).g), emergency: S.MKT.stats.emergency || 0 }; },
  /* replay what a keeper's units cost, one at a time, from raw stock n (independent of the code under test) */
  cost(town, id, j, n, q) { const k = this.dealers(town, id)[j], d = S.mktDefs(k).find(d => d.id === id); let c = 0; for (let i = 0; i < q; i++) { c += S.SIM.mktPrice({ s: { [id]: Math.max(0, n - i) } }, d, S.MKT.cfg); } return c; },
  shop(e, town, id) { const a = this.snap(e, town, id), ok = advShop(e), b = this.snap(e, town, id);
    const got = b.have - a.have, paid = a.gold - b.gold, took = b.purse.reduce((s, v, j) => s + v - a.purse[j], 0), drop = a.shelf.reduce((s, v, j) => s + (v ?? 0) - (b.shelf[j] ?? 0), 0);
    return { ok, got, paid, took, drop, emerg: b.emergency - a.emergency, gold: b.gold, shelf: b.shelf, purse: b.purse, quote: S.mktTownPrices(town)[id] }; } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx, pg, errs = page(b); new_char(pg); J(pg, HELP)
  FULL = "{ bandage: 12, draught: 2 }"   # an archer with these wants only arrows (ADV.cfg.stock: arrow 80)

  # 1. the report's case: one seller, 2 arrows on the shelf, emergency floor 10, an order of 80
  r = J(pg, """() => { const M = __M, e = M.setup({ i: 3, town: 'mynoc', gold: 40, bank: 400, have: %s, id: 'arrow', stock: [2] }); const r = M.shop(e, 'mynoc', 'arrow'); r.expect = M.cost('mynoc', 'arrow', 0, 2, 10); r.n = M.dealers('mynoc', 'arrow').length; return r; }""" % FULL)
  check(r['n'] == 1, 'Mynoc has one arrow dealer', r)
  check(r['got'] == 10, f"partial stock: an order of 80 gets the 10 the shelf and its emergency stock hold, not 80 (got {r['got']})", r)
  check(r['paid'] == r['expect'] and r['took'] == r['paid'], f"it pays exactly what the keeper charged unit by unit ({r['expect']} gold), and the purse gets exactly that (paid {r['paid']}, purse +{r['took']})", r)
  check(r['drop'] + r['emerg'] == r['got'] and r['drop'] == 2 and r['emerg'] == 8, 'items conserved: 10 = 2 off the shelf + 8 emergency stock (the documented source)', r)

  # 2. several sellers: the order is filled across them, each once
  r = J(pg, """() => { const M = __M, e = M.setup({ i: 3, town: 'skara', gold: 40, bank: 400, have: %s, id: 'arrow', stock: [2, 2] }); const r = M.shop(e, 'skara', 'arrow'); r.expect = M.cost('skara', 'arrow', 0, 2, 10) + M.cost('skara', 'arrow', 1, 2, 10); r.n = M.dealers('skara', 'arrow').length; return r; }""" % FULL)
  check(r['n'] == 2 and r['got'] == 20 and r['paid'] == r['expect'] and r['took'] == r['paid'] and r['drop'] + r['emerg'] == 20, f"two sellers: 20 arrows (10 each), {r['expect']} gold to both purses together", r)

  # 3. a dead seller sells nothing; the living one does
  r = J(pg, """() => { const M = __M, e = M.setup({ i: 3, town: 'skara', gold: 40, bank: 400, have: %s, id: 'arrow', stock: [2, 2], dead: [1] }); const r = M.shop(e, 'skara', 'arrow'); return r; }""" % FULL)
  check(r['got'] == 10 and r['shelf'][1] == 2 and r['purse'][1] == 0 and r['took'] == r['paid'], "a dead seller: its shelf and purse untouched, the living seller's 10 bought", r)
  r = J(pg, """() => { const M = __M, e = M.setup({ i: 3, town: 'skara', gold: 40, bank: 400, have: %s, id: 'arrow', stock: [2, 2], dead: [0, 1] }); const r = M.shop(e, 'skara', 'arrow'); M.setup({ i: 3, town: 'skara', id: 'arrow', dead: [] }); return r; }""" % FULL)
  check(r['got'] == 0 and r['paid'] == 0 and r['took'] == 0 and not r['ok'], 'every seller dead: nothing bought, nothing paid, nothing made up', r)

  # 4. rising unit price: two draughts at 25 then 26, quoted at 25 apiece
  r = J(pg, """() => { const M = __M, e = M.setup({ i: 3, town: 'moonglen', gold: 40, bank: 400, have: { bandage: 12, arrow: 80 }, id: 'draught', stock: [10, 10] });
    const q = __SF.mktTownPrices('moonglen').draught; const r = M.shop(e, 'moonglen', 'draught'); r.q = q; r.expect = M.cost('moonglen', 'draught', 0, 10, 2); return r; }""")
  check(r['got'] == 2 and r['paid'] == r['expect'] and r['took'] == r['paid'] and r['expect'] > 2 * r['q'], f"rising price: 2 draughts quoted {r['q']} each cost {r['expect']}, and that is what it pays and the keeper gets", r)

  # 5. not enough gold: 30 in the pack, nothing in the bank, 20 kept back: only what 10 gold really buys (1 + 1 + 4 × 2)
  r = J(pg, """() => { const M = __M, e = M.setup({ i: 3, town: 'mynoc', gold: 30, bank: 0, have: %s, id: 'arrow', stock: [2] }); const r = M.shop(e, 'mynoc', 'arrow'); r.bank = e.adv.bank; return r; }""" % FULL)
  check(r['got'] == 6 and r['paid'] == 10 and r['gold'] == 20 and r['bank'] >= 0 and r['took'] == r['paid'] and r['got'] == r['drop'] + r['emerg'] and r['got'] > 0, f"not enough gold: {r['got']} arrows for {r['paid']} gold, 20 kept back, nothing owed", r)

  # 6. two shoppers on consecutive ticks share one shelf: each gets and pays what the keeper really sold
  r = J(pg, """() => { const M = __M, e1 = M.setup({ i: 3, town: 'mynoc', gold: 40, bank: 400, have: %s, id: 'arrow', stock: [2] }); const a = M.shop(e1, 'mynoc', 'arrow');
    __SF.update(.05); const e2 = M.setup({ i: 0, town: 'mynoc', gold: 40, bank: 400, have: %s, id: 'arrow' }); const b = M.shop(e2, 'mynoc', 'arrow'); return { a, b }; }""" % (FULL, FULL))
  a, bb = r['a'], r['b']
  check(a['got'] == 10 and bb['got'] == 10 and a['took'] + bb['took'] == a['paid'] + bb['paid'] and bb['drop'] < .01 and bb['emerg'] == 10, 'two shoppers one tick apart: the second finds an empty shelf and gets only emergency stock; gold conserved across both', r)

  # 7. the purse cap: the part above it leaves the economy (the keeper's suppliers), as for players
  r = J(pg, """() => { const M = __M, cap = __SF.MKT.cfg.purseCap, e = M.setup({ i: 3, town: 'mynoc', gold: 40, bank: 400, have: %s, id: 'arrow', stock: [2], purse: cap - 5 }); const r = M.shop(e, 'mynoc', 'arrow'); r.cap = cap; return r; }""" % FULL)
  check(r['got'] == 10 and r['purse'][0] == r['cap'] and r['took'] == 5 and r['paid'] > 5, f"purse cap: pays {r['paid']}, the purse fills to {r['cap']}, the rest is the documented sink", r)

  # 8. nobody in the town deals in it: bought from outside at the quoted price, as before (documented external source)
  r = J(pg, """() => { const M = __M, e = M.setup({ i: 3, town: 'vespar', gold: 40, bank: 400, have: %s, id: 'arrow' }); const r = M.shop(e, 'vespar', 'arrow'); r.n = M.dealers('vespar', 'arrow').length; r.flat = __SF.SF.PRICES.arrow; return r; }""" % FULL)
  check(r['n'] == 0 and r['got'] == 80 and r['paid'] == 80 * r['quote'], f"no arrow dealer in Vespar: 80 arrows from outside at {r['quote']} apiece, as before", r)

  # 9. saved and reloaded: the shelf and the adventurer's pack and gold are what the transaction left
  r = J(pg, """() => { const M = __M, S = __SF, e = M.setup({ i: 3, town: 'mynoc', gold: 40, bank: 400, have: %s, id: 'arrow', stock: [5] }); const r = M.shop(e, 'mynoc', 'arrow'); S.save();
    return { r, id: e.actorId, have: S.SF.count(e.pack, 'arrow'), gold: S.SF.count(e.pack, 'gold') + e.adv.bank, shelf: S.mktShop(M.dealers('mynoc', 'arrow')[0]).s.arrow }; }""" % FULL)
  pg.reload(); pg.wait_for_timeout(400); pg.click('[data-c=cont]'); pg.wait_for_timeout(400); J(pg, HELP)
  r2 = J(pg, """id => { const M = __M, S = __SF, e = S.ADV.list.find(o => o.actorId === id); return { have: S.SF.count(e.pack, 'arrow'), gold: S.SF.count(e.pack, 'gold') + e.adv.bank, shelf: S.mktShop(M.dealers('mynoc', 'arrow')[0]).s.arrow }; }""", r['id'])
  check(r['r']['got'] == 10 and r2['have'] == r['have'] and r2['gold'] == r['gold'] and abs(r2['shelf'] - r['shelf']) < 1e-3, 'saved and reloaded: the arrows, the gold and the shelf are what the purchase left', {'before': r, 'after': r2})
  check(not errs, 'no page errors', errs[:5])
  ctx.close()

  # 10. switched off: the old flat way, the whole order at the fixed price
  ctx, pg, errs = page(b, '?mkt=off&tiers=off'); new_char(pg); J(pg, HELP)
  r = J(pg, """() => { const M = __M, e = M.setup({ i: 3, town: 'mynoc', gold: 40, bank: 400, have: %s, id: 'arrow' }); const r = M.shop(e, 'mynoc', 'arrow'); r.flat = __SF.SF.PRICES.arrow; return r; }""" % FULL)
  check(r['got'] == 80 and r['paid'] == 80 * r['flat'], '?mkt=off: the whole order at the fixed price, as before', r)
  check(not errs, 'no page errors (?mkt=off)', errs[:5])
  ctx.close(); b.close()
print('market purchase:', 'all passed' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
