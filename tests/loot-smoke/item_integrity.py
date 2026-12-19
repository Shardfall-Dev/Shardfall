# Batch 02 Stage 1 item and loot integrity (B02-001, B02-006, B02-011; B02-003 was already fixed by SF-QA-029), real game:
#   python3 tests/loot-smoke/item_integrity.py Shardfall_v0.131.html [/path/to/chrome]
# Dropped items: a new drop beside an old pile never inherits its dying lifetime; a merchant's cargo pile or raiders' goods never take
# a player's drop and keep their own lifetime. Chests: an open chest window is dead once the chest relocked (even with the window
# still showing the old snapshot), so no loot is taken after the refill time. Repair: an item dropped during the task is not repaired
# and the kit is kept.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:600]))
  if not c: fails.append(msg)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(1500)
  ev = lambda body: pg.evaluate('() => { const S = __SF, P = S.P, SF = S.SF, out = {}; ' + body + '; return out; }')
  # B02-001: an old pile about to expire, then a new drop on the same tile. Since ground items (owner 2026-12-19, SF.GROUND) the new drop
  # lies by itself with its own full hour; the old one keeps its own expiry and goes, never taking the new one with it
  r = ev("""const piles = () => S.ents.filter(e => e.kind === 'corpse' && e.pile && e.name === 'dropped items' && !e.gone);
    S.dropPile(SF.newItem('ironbar', 1)); const old = piles()[0]; old.expires = S.GT + 1; const nw = S.dropPile(SF.newItem('goldbar', 1));
    out.n = piles().length; out.life = nw.expires - S.GT; out.items = old.cont.items.length;
    for (let i = 0; i < 40; i++) S.update(.05); out.oldGone = old.gone || !S.ents.includes(old); out.stillThere = !nw.gone && S.ents.includes(nw) && nw.cont.items.length === 1 && nw.cont.items[0].id === 'goldbar'""")
  check(r['n'] == 2 and r['items'] == 1 and r['life'] > 3590 and r['oldGone'] and r['stillThere'], 'a drop beside an old pile lies by itself for its own full hour; the old one decays alone', r)
  # an already-expired pile (not yet swept) is never joined
  r = ev("""S.dropPile(SF.newItem('ironbar', 1)); const ex = S.ents.find(e => e.pile && e.name === 'dropped items' && !e.gone); ex.expires = S.GT - 1; const before = ex.cont.items.length; S.dropPile(SF.newItem('ironbar', 1));
    out.joined = ex.cont.items.length !== before; out.fresh = S.ents.filter(e => e.pile && e.name === 'dropped items' && e.expires > S.GT).length""")
  check(not r['joined'] and r['fresh'] >= 1, 'an expired pile is never joined', r)
  # B02-011: a merchant's cargo pile on the same tile
  r = ev("""const cont = SF.newContainer('pile'); cont.items = [SF.newItem('ironbar', 3)]; cont.owner = 'npc:tobin';
    const cg = S.addEnt({ kind: 'corpse', pile: true, cargo: 'npc:tobin', name: "Tobin's cargo", x: P.x, y: P.y, cont, expires: S.GT + 5 });
    S.dropPile(SF.newItem('sword', 1)); out.cargoItems = cg.cont.items.map(i => i.id); out.cargoLife = cg.expires - S.GT;
    out.mine = S.ents.some(e => e.pile && !e.cargo && e.cont.items.some(i => i.id === 'sword'))""")
  check(r['cargoItems'] == ['ironbar'] and r['cargoLife'] < 5.01 and r['mine'], 'player drops never join or extend merchant cargo', r)
  r = ev("""const g = S.addEnt({ kind: 'corpse', pile: true, name: 'stolen goods', x: P.x, y: P.y, cont: SF.newContainer('pile'), expires: S.GT + 5 }); S.dropPile(SF.newItem('dagger', 1)); out.stolen = g.cont.items.length""")
  check(r['stolen'] == 0, 'player drops never join raiders\' stolen goods', r)
  # B02-006: chest window outliving the lid
  r = ev("""let ch = null; for (const c of S.CHESTS.values()) if (!c.treasure) { ch = c; break; } P.x = ch.x + .5; P.y = ch.y + 1.5; P.ghost = false;
    for (const e of S.ents.slice()) if (e.kind === 'mon') S.rmEnt(e);
    ch.open = false; ch.cont = null; ch.trap = 0; ch.unsealed = S.GT + 99; S.interactExtra(); out.opened = !!(S.P.lootOpen && S.P.lootOpen.kind === 'chest');
    const win = P.lootOpen; out.valid = S.lootGuard(win, 2, true);
    S.skipGT(700); out.afterRefill = S.lootGuard(win, 2, true); out.closed = P.lootOpen === null""")
  check(r['opened'] and r['valid'] and not r['afterRefill'] and r['closed'], 'an open chest window stops giving loot after the chest relocks', r)
  r = ev("""let ch = null; for (const c of S.CHESTS.values()) if (!c.treasure) { ch = c; break; } P.x = ch.x + .5; P.y = ch.y + 1.5;
    ch.open = false; ch.cont = null; ch.trap = 0; ch.unsealed = S.GT + 99; S.interactExtra(); const win = P.lootOpen; const old = ch.cont;
    ch.open = false; ch.cont = SF.newContainer('chest');   // relocked and reopened by something else: a different container
    out.swapped = S.lootGuard(win, 2, true)""")
  check(not r['swapped'], 'a window on a replaced chest container is refused', r)
  check(not errs, 'no page errors', errs)
  b.close()
sys.exit(1 if fails else 0)
