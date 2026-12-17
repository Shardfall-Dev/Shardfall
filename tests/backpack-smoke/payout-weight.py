# QA launch 2026-12-17 finding 3, the other payouts (stacked on sell-weight.py / PR #623): the shipwright's and the architect's
# deed buy-backs, an escort fee, a contract reward and a quest purse paid gold into the backpack with no carrying check. Now (policy
# SF.PAYOUT_OVERFLOW 'bank', default) the coins that fit go in the backpack, the rest in the bank, and the seller is never past the limit;
# 'refuse' keeps a deed rather than paying past the limit. Server side: tests/server/unit/payout-capacity.test.ts.
# usage: python3 tests/backpack-smoke/payout-weight.py Shardfall_vX.html [/path/to/chrome]
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.313.html')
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
    pg.evaluate("o => __CC.quick(o)", {'name': 'Heavy', 'template': 'warrior'}); pg.wait_for_timeout(1200)
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, EQ = SF.EQ, out = {};
      P.str = 50; for (const s in P.equip) if (P.equip[s]) { SF.addItem(P.bank, P.equip[s]); P.equip[s] = null; }
      const room = () => EQ.capFor(P).kg - SF.containerKg(P.pack), all = () => SF.count(P.pack, 'gold') + SF.count(P.bank, 'gold');
      const fill = () => { const c = EQ.goldRoom(P); if (c > 0) SF.addItem(P.pack, SF.newItem('gold', c)); else if (room() < 0) SF.removeQty(P.pack, 'gold', Math.ceil(-room() / SF.ITEMS.gold.kg - 1e-6)); };
      const deed = (role, id, act, pol) => { const n = S.ents.find(e => e.kind === 'npc' && e.role === role && !e.gone); if (!n) return { none: role };
        SF.PAYOUT_OVERFLOW = pol; const it = SF.newItem(id, 1); SF.addItem(P.pack, it, { kg: 1e9, slots: Infinity }); fill(); P.x = n.x + 1; P.y = n.y; S.talk(n);
        const g0 = all(), b0 = SF.count(P.bank, 'gold'); S.ACT[act]({ u: it.uid }); SF.PAYOUT_OVERFLOW = 'bank';
        return { paid: all() - g0, bank: SF.count(P.bank, 'gold') - b0, room: room(), kept: SF.count(P.pack, id) }; };
      const plan = Object.keys(window.SF_HOUSING.PLANS).find(k => window.SF_HOUSING.buyBack(k) && SF.ITEMS[window.SF_HOUSING.deedId(k)]);
      out.ship = deed('shipwright', 'shipdeed_sloop', 'shipsell', 'bank'); out.shipRefuse = deed('shipwright', 'shipdeed_sloop', 'shipsell', 'refuse');
      out.arch = deed('architect', window.SF_HOUSING.deedId(plan), 'hosell', 'bank'); out.archRefuse = deed('architect', window.SF_HOUSING.deedId(plan), 'hosell', 'refuse');
      fill(); const g0 = all(), fr = EQ.payFound(P, 700); out.found = { paid: all() - g0, bank: SF.count(P.bank, 'gold'), room: room(), r: fr };
      return out; }""")
    for k in ('ship', 'arch'):
        s, rf = r[k], r[k + 'Refuse']
        if 'none' in s: check(False, f'a {s["none"]} is in the world', s); continue
        check(s['paid'] > 0 and s['room'] >= -1e-9 and s['bank'] > 0, f'{k} deed sold at the limit: whole price, within the limit, overflow in the bank', s)
        check(rf['paid'] == 0 and rf['kept'] == 1, f"{k} deed with the 'refuse' policy: refused, the deed stays", rf)
    f_ = r['found']; check(f_['paid'] == 700 and f_['room'] >= -1e-9 and f_['r']['bank'] == 700, 'found gold (escort fee, contract, quest purse) at the limit: whole, within the limit, overflow in the bank', f_)
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
