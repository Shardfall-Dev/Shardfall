# House deeds sold back offline (bug 2026-12-14, v0.307): Oswin's Beam & Measure paid 1 gold for every deed. The offline sale read
# SF_HOUSING.buyBack as a rate, but it is the function the server uses (floor(price × BUYBACK_RATE)), so price × function was NaN and a
# NaN gold item became 1 coin. Every placeable deed must pay exactly SF_HOUSING.buyBack(plan) (the server's number, economy.ts deedBack),
# the panel must show it, buying then selling must lose the other 30 % (no gold source), and no other keeper buys a deed (as online).
# usage: python3 tests/housing-smoke/deed-buyback.py Shardfall_vX.html [/path/to/chrome]
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.308.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got!r})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--headless=new'])
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Seller', 'template': 'warrior'}); pg.wait_for_timeout(1200)
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, HS = SF_HOUSING, n = S.ents.find(e => e.kind === 'npc' && e.role === 'architect');
      if (!n) return { none: true }; P.x = n.x + 1; P.y = n.y; SF.addItem(P.bank, SF.newItem('gold', 3000000));
      const all = () => SF.count(P.pack, 'gold') + SF.count(P.bank, 'gold'), out = { plans: {} };
      for (const k of Object.keys(HS.PLANS).filter(k => !HS.PLANS[k].later)) { S.talk(n); const g0 = all(); S.ACT.hobuy({ k }); const bought = g0 - all();
        S.talk(n); const html = document.querySelector('#panel') ? document.querySelector('#panel').innerHTML : '';
        const it = P.pack.items.find(i => i.id === 'deed_' + k), g1 = all(); S.ACT.hosell({ u: it.uid });
        out.plans[k] = { price: HS.PLANS[k].price, want: HS.buyBack(k), bought, paid: all() - g1, left: SF.count(P.pack, 'deed_' + k),
          shown: html.includes(HS.buyBack(k).toLocaleString('en-GB') + ' g'), nan: /NaN/.test(html), pct: html.includes('70 %') }; }
      /* no other keeper buys a deed offline (online economy.ts sellPrice refuses d.deed at every shop) */
      const k2 = S.ents.find(e => e.kind === 'npc' && e.role === 'smith' && !e.gone) || S.ents.find(e => e.kind === 'npc' && S.SHOPS && S.SHOPS[e.role] && !e.gone);
      const d = SF.newItem('deed_cottage_timber', 1); SF.addItem(P.pack, d); P.x = k2.x + 1; P.y = k2.y; S.talk(k2); const on = S.MKT.on; S.MKT.on = false;   // the living market off: no purse, so the keeper's own rule is what refuses it
      const g2 = all(); S.ACT.sell({ u: d.uid }); S.MKT.on = on; out.other = { role: k2.role, panel: S.PANEL_K, kept: SF.count(P.pack, 'deed_cottage_timber'), paid: all() - g2 };
      return out; }""")
    if r.get('none'): check(False, 'Oswin Marl is in the world', r)
    else:
        for k, v in r['plans'].items():
            check(v['bought'] == v['price'], f'{k}: the deed costs its price ({v["price"]})', v)
            check(v['paid'] == v['want'] == v['price'] * 7 // 10 and v['left'] == 0, f'{k}: Oswin buys it back for {v["want"]} gold, the server\'s number', v)
            check(v['bought'] - v['paid'] > 0, f'{k}: buying then selling loses gold (no gold source)', v)
            check(v['shown'] and v['pct'] and not v['nan'], f'{k}: the panel shows the 70 % rate and the buy-back price, no NaN', v)
        check(r['plans'].get('longhouse_l', {}).get('paid') == 98000, 'the corner house deed pays 98,000', r['plans'].get('longhouse_l'))
        check(r['other']['kept'] == 1 and r['other']['paid'] == 0, 'no other keeper buys a house deed', r['other'])
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
