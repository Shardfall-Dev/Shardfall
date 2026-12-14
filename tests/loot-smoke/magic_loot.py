# Magic loot breadth (UOR-7, docs/design/MAGIC_LOOT.md) in the real game (Playwright + Chrome):
#   python3 tests/loot-smoke/magic_loot.py Shardfall_v0.249.html [/path/to/chrome]
# A wand is refused unidentified, then casts on one charge (no reagents, mana or Magery) at its own power and is released at a
# creature; a charged ring works only worn and its boon lands on the wearer at once; a silvered weapon hits the dead harder; a
# strong creature's kill can drop one more magic item; the item card names Shardfall's tier names and offers Use; identifying
# names the property.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:700]))
  if not c: fails.append(msg)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(1500)
  ev = lambda body: pg.evaluate('() => { const S = __SF, SF = S.SF, P = S.P, ML = SF.MAGIC_LOOT, out = {}; ' + body + '; return out; }')
  # open ground away from creatures and the protected roads
  ev("""let best = null; for (let r = 30; r < 160 && !best; r += 3) for (let a = 0; a < 16 && !best; a++) { const x = Math.floor(P.x + Math.cos(a * Math.PI / 8) * r) + .5, y = Math.floor(P.y + Math.sin(a * Math.PI / 8) * r) + .5;
      if (!S.protAt(x, y) && S.canStand(P, x, y) && S.canStand(P, x + 4, y) && !S.levelAt(Math.floor(x), Math.floor(y))) best = [x, y]; }
    if (best) { P.x = best[0]; P.y = best[1]; } for (const e of S.ents) if (e.kind === 'mon' && Math.hypot(e.x - P.x, e.y - P.y) < 30) S.rmEnt(e);""")
  # 1. a wand: refused unidentified; then one charge, held at its power, released at a creature
  r = ev("""P.mana = 0; SF.SK.set ? 0 : 0; P.skills.magery.v = 0;
    const w = SF.newItem('wand', 1, { material: 'yew', charm: { s: 'magery.05', c: 3, p: 100, l: 5 }, unid: true }); SF.addItem(P.pack, w); window.__w = w;
    const n0 = S.LOG ? S.LOG.length : 0; S.ACT.mcharm({ u: w.uid }); out.prepUnid = !!P.prep; out.unidLog = (S.LOG || []).slice(-3).map(l => l.t || l.msg || l[0] || String(l)).join(' | ');
    delete w.unid; S.ACT.mcharm({ u: w.uid }); out.prep = !!P.prep && !!P.prep.wand; out.pearls = SF.count(P.pack, 'black_pearl'); if (P.prep) P.prep.t1 = S.GT;""")
  pg.wait_for_timeout(400)
  r2 = ev("""const w = window.__w; out.held = P.held && P.held.sp.id; out.pow = P.held && P.held.pow; out.c = w.charm.c; out.mana = P.mana;
    const m = S.spawnMon('troll', 1, 0); m.x = P.x + 3; m.y = P.y; m.hp = m.max = 5000; m.state = 'idle'; m.target = null; window.__m = m; out.rel = S.releaseHeld(m); out.after = !!P.held""")
  check(not r['prepUnid'], 'an unidentified wand is refused', r)
  check(r['prep'] and r2['held'] == 'magery.05' and r2['pow'] == 100 and r2['c'] == 2, 'a wand casts on one charge at its own power (Magery 0, no mana)', [r, r2])
  check(r2['rel'] and not r2['after'], 'the wand\'s spell is released at a creature', r2)
  # 2. a charged ring: refused in the pack; worn, Giant Strength lands on the wearer at once
  r = ev("""const ring = SF.EQ.make('ring', { origin: 'loot' }); ring.charm = { s: 'magery.16', c: 2, p: 88, l: 4 }; SF.addItem(P.pack, ring); window.__r = ring; P.spellReadyAt = 0;
    S.ACT.mcharm({ u: ring.uid }); out.packPrep = !!P.prep;
    P.pack.items.splice(P.pack.items.indexOf(ring), 1); P.equip.ring = ring; out.str0 = P.str; S.ACT.mcharm({ u: ring.uid }); out.prep = !!P.prep; if (P.prep) P.prep.t1 = S.GT;""")
  pg.wait_for_timeout(400)
  r2 = ev("""out.str = P.str; out.c = window.__r.charm.c; out.held = !!P.held; out.A = SF.MAGERY.A(88)""")
  check(not r['packPrep'], 'a charged ring in the pack is refused (wear it)', r)
  check(r['prep'] and r2['c'] == 1 and not r2['held'] and r2['str'] == r['str0'] + r2['A'], 'a worn ring\'s Giant Strength goes off on the wearer at the ring\'s power', [r, r2])
  # 3. a silvered weapon hits the dead harder (the same dice)
  r = ev("""const sw = SF.EQ.make('broadsword', { origin: 'loot' }); SF.addItem(P.pack, sw); S.unequipTo && S.unequipTo('weapon'); P.equip.weapon = sw; S.weaponChanged && S.weaponChanged();
    const sk = S.spawnMon('skeleton', 1, 0); sk.x = P.x + 1; sk.y = P.y; sk.hp = sk.max = 99999;
    const hit = () => { S.setRng(() => .3); const h0 = sk.hp; S.applyBlow(S.fighter(P), sk); S.setRng(null); return h0 - sk.hp; };
    sw.magic = { k: 'dmg', l: 1 }; out.plain = hit(); sw.magic = { k: 'dmg', l: 1, s: 'dead' }; out.silver = hit(); sw.magic = { k: 'dmg', l: 1, s: 'web' }; out.other = hit(); S.rmEnt(sk)""")
  check(r['plain'] > 0 and r['silver'] >= r['plain'] * 1.6 and r['other'] == r['plain'], 'a silvered weapon hits the dead harder; another family does not', r)
  # 4. a strong creature's kill rolls the tier drop (every chance passes with the dice low)
  r = ev("""S.setRng(() => .01); const m = S.spawnMon('ettin', 1, 0); m.x = P.x + 1; m.y = P.y; S.killMon(m, P); S.setRng(null);
    const c = S.ents.filter(e => e.kind === 'corpse' && e.mon === 'ettin').pop(); out.items = c ? c.cont.items.filter(i => i.magic || i.charm).map(i => i.id + (i.unid ? '?' : '')) : null""")
  check(r['items'] and len(r['items']) >= 1 and all(x.endswith('?') for x in r['items']), 'a strong creature can drop one more magic item, unidentified', r)
  # 5. the item card names Shardfall's tiers and offers Use; identification names the property
  r = ev("""const k = SF.EQ.make('kryss', { origin: 'loot' }); k.magic = { k: 'dmg', l: 3, d: 2, s: 'brute' }; SF.addItem(P.pack, k); window.__k = k; if (!document.querySelector('#panel') || document.querySelector('#panel').hidden) S.ACT.bag()""")
  pg.wait_for_timeout(200)
  pg.evaluate("() => __SF.ACT.baginspect({ u: window.__k.uid })"); pg.wait_for_timeout(200)
  card = pg.evaluate("() => { const c = document.querySelector('#ipop'); return c && !c.hidden ? c.innerText : null; }")
  check(card and 'Damage +15 % (rending)' in card and 'Durability +40 % (seasoned)' in card and 'Brutebane' in card, 'the item card shows the properties in Shardfall\'s names', card)
  pg.evaluate("() => { const c = document.querySelector('#ipop .ipx'); if (c) c.click(); }"); pg.wait_for_timeout(100)
  pg.evaluate("() => __SF.ACT.baginspect({ u: window.__w.uid })"); pg.wait_for_timeout(200)
  use = pg.evaluate("() => { const b = document.querySelector('#ipop [data-a=mcharm]'); return b && b.textContent; }")
  check(use and 'charge' in use, 'a wand\'s card offers Use with its charges', use)
  pg.evaluate("() => { const c = document.querySelector('#ipop .ipx'); if (c) c.click(); }")
  bad = [e for e in errs if 'favicon' not in e]
  check(not bad, 'no page errors', bad[:5])
  b.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
sys.exit(1 if fails else 0)
