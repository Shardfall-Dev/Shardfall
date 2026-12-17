# QA launch 2026-12-17 finding 3: a sale to a keeper added its gold to the backpack with no carrying check (STR 50, 85,950 gold, sell
# one scroll: 86 kg became 86.054 kg at an 86 kg limit), with the living market on and off. Policy SF.PAYOUT_OVERFLOW (src/equipment.js):
# 'bank' (default, as the architect's deed buy-back): the coins that fit go to the backpack, the rest to the bank, the sale unchanged;
# 'refuse': refused before the item, the keeper's purse, stock, stats or quests move. Server side: tests/server/unit/sell-capacity.test.ts.
# usage: python3 tests/backpack-smoke/sell-weight.py Shardfall_vX.html [/path/to/chrome]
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
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, EQ = SF.EQ, out = { policy: SF.PAYOUT_OVERFLOW };
      const n = S.ents.find(e => e.kind === 'npc' && e.role === 'smith' && !e.gone); if (!n) return { none: true };
      P.str = 50; for (const s in P.equip) if (P.equip[s]) { SF.addItem(P.bank, P.equip[s]); P.equip[s] = null; }   // empty equipment, as reported
      const room = () => EQ.capFor(P).kg - SF.containerKg(P.pack), all = () => SF.count(P.pack, 'gold') + SF.count(P.bank, 'gold');
      const fill = () => { const c = EQ.goldRoom(P); if (c > 0) SF.addItem(P.pack, SF.newItem('gold', c)); else if (room() < 0) SF.removeQty(P.pack, 'gold', Math.ceil(-room() / SF.ITEMS.gold.kg - 1e-6)); };   // exactly at the limit
      const sellOne = (id, q, all_) => { const it = SF.newItem(id, q); SF.addItem(P.pack, it, { kg: 1e9, slots: Infinity }); fill(); P.x = n.x + 1; P.y = n.y; S.talk(n);
        const purse = S.mktPurse(n), g0 = all(), b0 = SF.count(P.bank, 'gold'), left0 = SF.count(P.pack, id); S.ACT.sell({ u: it.uid, all: all_ });
        return { paid: all() - g0, bank: SF.count(P.bank, 'gold') - b0, sold: left0 - SF.count(P.pack, id), room: room(), purse: purse === null ? null : purse - S.mktPurse(n) }; };
      for (const on of [false, true]) { const was = S.MKT.on; S.MKT.on = on;
        out[on ? 'on' : 'off'] = { scroll: sellOne('scroll.57', 1), contract: sellOne('vendor_contract', 1), bars: sellOne('ironbar', 10, true) }; S.MKT.on = was; }
      /* the other answer: refused, nothing moves (market on: the keeper's purse and shelf too) */
      SF.PAYOUT_OVERFLOW = 'refuse'; const was = S.MKT.on; S.MKT.on = true;
      const it = SF.newItem('vendor_contract', 1); SF.addItem(P.pack, it, { kg: 1e9, slots: Infinity }); fill(); S.talk(n);
      const snap = JSON.stringify([P.pack.items, P.bank.items, S.mktShop(n), S.MKT.stats]); S.ACT.sell({ u: it.uid });
      out.refuse = { same: snap === JSON.stringify([P.pack.items, P.bank.items, S.mktShop(n), S.MKT.stats]), kept: SF.count(P.pack, 'vendor_contract') };
      SF.PAYOUT_OVERFLOW = 'bank'; S.MKT.on = was; return out; }""")
    if r.get('none'): check(False, 'a smith is in the world', r)
    else:
        check(r['policy'] == 'bank', 'default policy: coins that do not fit go to the bank', r['policy'])
        for m in ('off', 'on'):
            s, c, b = r[m]['scroll'], r[m]['contract'], r[m]['bars']
            check(s['sold'] == 1 and s['paid'] > 0 and s['room'] >= -1e-9, f'market {m}: the reported scroll sold at the limit leaves the seller within it', s)
            check(c['sold'] == 1 and c['paid'] > 0 and c['room'] >= -1e-9, f'market {m}: a light valuable (vendor contract) sold at the limit leaves the seller within it', c)
            check(c['bank'] > 0 and c['bank'] <= c['paid'], f'market {m}: the coins past the limit are in the bank, the whole payout kept', c)
            if m == 'on': check(s['purse'] == s['paid'] and c['purse'] == c['paid'], 'market on: what left the purse is what the seller got', [s, c])
            check(b['sold'] > 0 and b['bank'] == 0 and b['room'] >= -1e-9, f'market {m}: selling heavy bars makes room for their price (all in the pack)', b)
        check(r['refuse']['same'] and r['refuse']['kept'] == 1, "'refuse' policy: the sale is refused and nothing moves (pack, bank, shop, stats)", r['refuse'])
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
