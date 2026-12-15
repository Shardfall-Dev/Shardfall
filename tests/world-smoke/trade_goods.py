# Trade goods in the built game, offline (docs/design/TOWN_TRADE.md "Trade goods", owner yes 2026-12-14): Vespar's fishmonger sells
# barrels of salt fish off its shelf (and no other keeper does), the shop panel lists them, Mynoc pays well for the first barrel and less
# for each one after (the whole town, not one keeper), the keeper's purse pays, Vespar buys one back only at the plain rate, the demand
# recovers with the game clock and is saved in the town ledger (life.mktd) and loaded back; an older save without it starts fresh.
# usage: python3 tests/world-smoke/trade_goods.py Shardfall_v0.308.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.308.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:1500])); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f + '?tiers=off'); pg.wait_for_selector('[data-c=new]')
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman'}); pg.wait_for_timeout(300)
  r = pg.evaluate("""() => { const S = __SF, SF = S.SF, TT = SF_TOWNTRADE, K = S.mktKeepers();
    const all = Object.values(K).flat(), sellers = all.filter(n => S.mktShopIds(n).includes('tg_saltfish'));
    const home = sellers[0], myn = K.mynoc || [], L = SF.PRICES.tg_saltfish, w = TT.want('mynoc', 'tg_saltfish');
    const price0 = S.mktPriceOf(home, 'tg_saltfish'), b = S.mktBuy(home, 'tg_saltfish', 3, 1e6); if (b.ok) b.undo && 0;
    S.P.x = home.x + 1; S.P.y = home.y; S.P.talkTo = home; const html = (S.openPanel('shop'), document.body.innerHTML.includes('Barrel of salt fish'));
    const it = SF.newItem('tg_saltfish', 6, null), first = S.mktSellPrice(myn[0], it);
    const shop = S.mktShop(myn[0]); shop.g = 1e5; const sold = S.mktSell(myn[0], it, 4);
    const next = S.mktSellPrice(myn[1], it), atHome = S.mktSellPrice(home, it);
    const saved = JSON.parse(JSON.stringify(S.lifeSave())), d = saved.mktd;
    S.mktDemandLoad(undefined); const fresh = S.mktSellPrice(myn[0], it); S.mktDemandLoad(d); const back = S.mktSellPrice(myn[0], it);
    S.skipGT(300 * 24 * 5); const later = S.mktSellPrice(myn[0], it);
    return { sellers: sellers.map(n => n.name + ' ' + (n.town || '')), price0, low: Math.round(L * TT.TRADE.BUY), bought: b.ok, html, L, w, first, sold, next, atHome, plain: SF.sellPrice(it, .4),
      d, later, back, fresh }; }""")
  check(len(r['sellers']) == 1 and 'vespar' in r['sellers'][0], "one keeper sells salt fish, in Vespar", r)
  check(r['price0'] == r['low'] and r['bought'], "off a full shelf at the list × 0.65, and it can be bought", r)
  check(r['html'], "the shop panel lists the barrel")
  check(r['first'] == round(r['L'] * r['w']), "Mynoc pays the want for the first barrel", r)
  check(r['sold']['ok'] and r['sold']['qty'] == 4 and r['sold']['gold'] < 4 * r['first'], "four sold, each for less than the one before", r['sold'])
  check(r['next'] < r['first'], "another Mynoc keeper pays less too: the whole town was flooded", r)
  check(r['atHome'] <= round(r['plain'] * 1.1) and r['atHome'] < r['low'], "Vespar buys it back only at the plain rate (the market's curve on it), under its lowest price", r)
  check(bool(r['d'] and r['d'].get('mynoc', {}).get('tg_saltfish')), "the demand is in the saved town ledger", r['d'])
  check(r['later'] == r['first'], "five game days later Mynoc wants it again", r)
  check(r['back'] == r['next'], "loaded back, the flood is remembered", r)
  check(r['fresh'] == r['first'], "an older save without it: every town wants", r)
  check(not errs, 'no page errors', errs)
  b.close()
print('FAILED %d' % fails if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
