# QA v0.311 mega playtest P1 (docs/qa/2026-12-15-v0311 on branch audit/v0.311-mega-playtest-2026-12-15): a load merged into one stack
# too heavy to lift at once must come back out of a pack horse, a pack mule and an offline ship's hold in legal trips, also from a save
# made while overloaded, and the animal must then stable and the ship dry-dock. Driven through the rendered windows (desktop clicks
# and, at 844x390, touch taps), in the built game (Playwright + Chrome).
# Checks, for each viewport: Take all of the merged stack is refused with nothing moved; the window's number field defaults to what
# fits; nonsense and stale amounts are refused with nothing moved; part takes (also two taps in a row) move exactly that many;
# after every move the units are conserved and every live item id is distinct; after a save and reload the oversized stack still
# comes out in parts; the emptied horse and mule stable, the emptied sloop dry-docks into its deed; the hold and the pack window use
# the backpack's weight unit; on a landscape phone the helm bar is hidden while the hold is open and the last row can be reached.
# usage: python3 tests/cargo-smoke/run.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
f = os.path.abspath(args[0] if args else 'Shardfall_v0.311.html')
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1

# helpers put on window for every page: units of an id across containers, every live uid, the last log line
HELP = """() => { const S = __SF, SF = S.SF, P = S.P;
  window.__C = {
    units: (id, conts) => conts.reduce((a, c) => a + SF.count(c, id), 0),
    uids: conts => { const u = []; for (const c of conts) for (const it of c.items) u.push(it.uid); return u; },
    last: () => (S.LOG.slice(-1)[0] || {}).t || '',
    add: (bag, id, n) => { const it = SF.newItem(id, n); const r = SF.addItem(bag, it, bag === P.pack ? SF.EQ.capFor(P) : undefined); if (!r.ok) throw Error(r.reason); return it; },
    near: role => { const e = S.ents.find(x => x.kind === 'npc' && (role instanceof RegExp ? role.test(x.name) : x.role === role)); P.x = e.x + 1; P.y = e.y + .5; P.talkTo = e; return e; },
    offload: () => { for (const it of P.pack.items.filter(i => i.id === 'ironbar').slice()) SF.transfer(P.pack, P.bank, it.uid); }   // a trip to the bank
  }; }"""

def run(b, width, height):
  touch = width < 900
  pg = b.new_page(viewport={'width': width, 'height': height}, is_mobile=touch, has_touch=touch); errs = []
  pg.set_default_timeout(15000)
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate("localStorage.clear(); localStorage.setItem('shardfall.hearthwake', 'off')"); pg.reload();   # from 18 December to 6 January the feast's own greeting can land over the refusal read below
  pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Astrid', 'template': 'warrior'}); pg.wait_for_function('window.__SF && !!__SF.P')
  J = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
  J("() => { for (const m of __SF.ents) if (m.kind === 'mon') m.pacified = 1e12; }"); J(HELP)
  tag = f'[{width}x{height}] '
  def press(sel):
    loc = pg.locator(sel).first
    if touch: loc.tap()
    else: loc.click()
  def field(sel, v):
    pg.locator(sel).first.fill(str(v))

  # ---------- pack animals: horse then mule ----------
  for kind in ('pack_horse', 'pack_mule'):
    r = J("""k => { const S = __SF, SF = S.SF, P = S.P, C = __C, D = S.stableDev; C.near(/Rolf/); P.pack.items = P.pack.items.filter(i => i.id !== 'gold' && i.id !== 'ironbar');
      P.bank.items = P.bank.items.filter(i => i.id !== 'ironbar'); C.add(P.pack, 'gold', 1500);
      D.openPanel('trainer'); document.querySelector('[data-a=packbuy][data-t=' + k + ']').click();
      const h = S.ents.find(e => e.kind === 'pet' && e.type === k && !e.gone); if (!h) return null; P.sel = h; h.x = P.x + .8; h.y = P.y; h.order = 'stay';
      const loads = []; for (let i = 0; i < 4; i++) { const it = C.add(P.pack, 'ironbar', 60); S.ACT.beastopen(); document.querySelector('[data-a=beastput][data-u="' + it.uid + '"]').click(); loads.push(SF.count(h.cont, 'ironbar')); }
      return { loads, stacks: h.cont.items.length, cap: SF.carryCap(P), wt: SF.containerKg(h.cont) * SF.WU, note: document.querySelector('#panel .note').textContent }; }""", kind)
    check(r and r['loads'] == [60, 120, 180, 240] and r['stacks'] == 1, tag + kind + ': four loads of 60 bars merge into one stack of 240 (the playtest\'s setup)', r)
    check(r and r['wt'] > r['cap'] and ' wt' in r['note'], tag + kind + ': the stack outweighs what the character can carry; the window shows the backpack\'s unit (wt)', r)
    S0 = "() => { const S = __SF, P = S.P, h = S.ents.find(e => e.kind === 'pet' && e.type === '%s' && !e.gone); return { pet: __C.units('ironbar', [h.cont]), pack: __C.units('ironbar', [P.pack]), bank: __C.units('ironbar', [P.bank]), uids: __C.uids([h.cont, P.pack, P.bank]), last: __C.last(), stacks: h.cont.items.length }; }" % kind
    st = lambda: J(S0)
    def conserved(s, msg):
      ok = s['pet'] + s['pack'] + s['bank'] == 240 and len(s['uids']) == len(set(s['uids']))
      check(ok, tag + kind + ': ' + msg + ' (units conserved, live ids distinct)', s)
    # Take all is refused with nothing moved
    J("() => __SF.ACT.beastopen()"); press('[data-a=beasttake]:not([data-part])')
    s = st(); check(s['pet'] == 240 and s['pack'] == 0 and 'heavy' in s['last'].lower(), tag + kind + ': Take all of the merged 240 is refused, nothing moves', s)
    # the field defaults to what fits
    fit = J("() => { const S = __SF, SF = S.SF, P = S.P, it = S.ents.find(e => e.kind === 'pet' && e.type === '%s' && !e.gone).cont.items[0], el = document.getElementById('beasttake-' + it.uid); return { v: el ? +el.value : null, fit: SF.fitQty ? SF.fitQty(P.pack, it, SF.EQ.capFor(P)) : null }; }" % kind)
    check(fit['v'] is not None and fit['v'] == fit['fit'] and 0 < fit['v'] < 240, tag + kind + ': the Take field is there and defaults to what fits in the backpack', fit)
    if fit['v'] is None: continue   # no way to take a part: the rest cannot run (the bug this suite guards)
    # nonsense amounts change nothing
    bad = []
    for v in ['0', '-5', '241', '2.5e9', '']:
      J("() => __SF.ACT.beastopen()"); uid = J("() => __SF.ents.find(e => e.kind === 'pet' && e.type === '%s' && !e.gone).cont.items[0].uid" % kind)
      field('#beasttake-%d' % uid, v); press('[data-a=beasttake][data-part]'); s = st()
      if s['pet'] != 240 or s['pack'] != 0: bad.append([v, s])
    check(not bad, tag + kind + ': 0, -5, 241, 2.5e9 and an empty field are refused with nothing moved', bad)
    # a save made with the oversized stack loads and still comes out in parts (horse only: the mule checks the live path)
    if kind == 'pack_horse':
      J("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(400); pg.locator('[data-c=cont]').first.click(); pg.wait_for_function('window.__SF && !!__SF.P'); J(HELP)
      J("() => { const S = __SF, P = S.P, h = S.ents.find(e => e.kind === 'pet' && e.type === 'pack_horse' && !e.gone); __C.near(/Rolf/); h.x = P.x + .8; h.y = P.y; h.order = 'stay'; P.sel = h; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; }")
      s = st(); check(s['pet'] == 240 and s['stacks'] == 1, tag + kind + ': after save and reload the horse still carries the merged 240', s)
    # stale amount: the field says more than is left after another take
    J("() => __SF.ACT.beastopen()"); uid = J("() => __SF.ents.find(e => e.kind === 'pet' && e.type === '%s' && !e.gone).cont.items[0].uid" % kind)
    field('#beasttake-%d' % uid, 240)
    J("() => { const S = __SF, SF = S.SF, P = S.P, h = S.ents.find(e => e.kind === 'pet' && e.type === '%s' && !e.gone); SF.transfer(h.cont, P.pack, h.cont.items[0].uid, 10, { cap: SF.EQ.capFor(P) }); __C.offload(); }" % kind)
    press('[data-a=beasttake][data-part]'); s = st()
    check(s['pet'] == 230 and s['pack'] == 0 and s['bank'] == 10, tag + kind + ': a stale amount (240 typed, 230 left) is refused with nothing moved', s)
    conserved(s, 'after the stale refusal')
    # legal trips: take what fits (two taps in a row on the first trip), offload, repeat; then stable
    trips, ok_trips = 0, True
    while trips < 20:
      J("() => __SF.ACT.beastopen()"); s = st()
      if s['pet'] == 0: break
      before = s
      press('[data-a=beasttake][data-part]')
      if trips == 0:
        press('[data-a=beasttake][data-part]')   # rapid repeat: the second tap finds the backpack full and moves nothing
      s = st(); moved = before['pet'] - s['pet']
      if moved <= 0 or s['pack'] != before['pack'] + moved: ok_trips = False; check(False, tag + kind + f': trip {trips + 1} moved what fits', [before, s]); break
      conserved(s, f'trip {trips + 1} took {moved}')
      J("() => __C.offload()"); trips += 1
    s = st(); check(ok_trips and s['pet'] == 0 and s['bank'] == 240 and trips >= 2, tag + kind + f': the whole load came off in {trips} legal trips', s)
    r = J("""k => { const S = __SF, P = S.P, C = __C, D = S.stableDev, h = S.ents.find(e => e.kind === 'pet' && e.type === k && !e.gone); C.near(/Rolf/); h.x = P.x + .8; h.y = P.y;
      D.openPanel('trainer'); const n0 = S.stableRows().length; const b = document.querySelector('[data-a=stablein]'); if (b) b.click();
      return { rows: S.stableRows().length - n0, gone: !S.ents.some(e => e.kind === 'pet' && e.type === k && !e.gone), last: C.last() }; }""", kind)
    check(r['rows'] == 1 and r['gone'], tag + kind + ': the emptied animal is stabled', r)

  # ---------- offline sloop ----------
  r = J("""() => { const S = __SF, SF = S.SF, P = S.P, X = __SHIPS, C = __C; P.pack.items = P.pack.items.filter(i => i.id !== 'ironbar'); P.bank.items = P.bank.items.filter(i => i.id !== 'ironbar');
    C.add(P.bank, 'gold', 20000); const n = C.near('shipwright'); S.talk(n); document.querySelector('[data-a=shipbuy][data-k=sloop]').click(); const deed = P.pack.items.find(x => x.id === 'shipdeed_sloop');
    P.x = 331.5; P.y = 1120.5; X.place(deed.uid, { x: 331.5, y: 1124.5 }); X.tick(.05); X.cmd('board'); const s = X.V.list[0]; if (!s) return null;
    const q = [0, .7, -.7].map(d => X.S.toWorld(s, X.S.parts(s.kind).hold[0] - 1, d)).find(q => X.S.deckOk(s, ...q)); [P.x, P.y] = q; const loads = [];
    for (let i = 0; i < 5; i++) { const it = C.add(P.pack, 'ironbar', 45); X.cmd('hold'); document.querySelector('[data-a=shipstow][data-u="' + it.uid + '"]').click(); loads.push(SF.count(s.hold, 'ironbar')); }
    return { loads, stacks: s.hold.items.length, note: document.querySelector('#panel .note').textContent }; }""")
  check(r and r['loads'] == [45, 90, 135, 180, 225] and r['stacks'] == 1, tag + 'sloop: five stows of 45 bars merge into one stack of 225 (the playtest\'s setup)', r)
  check(r and ' wt' in r['note'] and 'stones' not in r['note'], tag + 'sloop: the hold counts weight in the backpack\'s unit (wt), not stones', r)
  SS = "() => { const S = __SF, P = S.P, s = __SHIPS.V.list[0]; return { hold: s ? __C.units('ironbar', [s.hold]) : -1, pack: __C.units('ironbar', [P.pack]), bank: __C.units('ironbar', [P.bank]), uids: s ? __C.uids([s.hold, P.pack, P.bank]) : [], last: __C.last(), ships: __SHIPS.V.list.length }; }"
  st = lambda: J(SS)
  J("() => __SHIPS.cmd('hold')"); press('[data-a=shiptake]:not([data-part])')
  s = st(); check(s['hold'] == 225 and s['pack'] == 0 and 'heavy' in s['last'].lower(), tag + 'sloop: Take all of the merged 225 is refused, nothing moves', s)
  if touch:
    lay = J("""() => { const bar = document.getElementById('shipbar'), p = document.getElementById('panel'); p.scrollTop = p.scrollHeight;
      const rows = p.querySelectorAll('.row'), last = rows[rows.length - 1], rc = last.getBoundingClientRect(), x = rc.left + rc.width / 2, y = Math.min(rc.bottom - 4, innerHeight - 2);
      const at = document.elementFromPoint(x, y); return { bar: bar ? getComputedStyle(bar).display : 'none', inView: rc.bottom <= innerHeight + .5 && rc.top >= 0, onPanel: !!(at && p.contains(at)) }; }""")
    check(lay['bar'] == 'none' and lay['inView'] and lay['onPanel'], tag + 'sloop: with the hold open the helm bar is hidden and the last row scrolls into reach, not under anything', lay)
    pg.screenshot(path=os.path.join(os.environ.get('SHOTS', '/tmp'), f'cargo-{width}-hold.png'))
  if not J("() => !!document.querySelector('[data-a=shiptake][data-part]')"):
    check(False, tag + 'sloop: the hold offers a Take field for part of the stack'); pg.close(); return
  # an old save made with the oversized hold: save, reload, Continue
  J("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(400); pg.locator('[data-c=cont]').first.click(); pg.wait_for_function('window.__SF && !!__SF.P'); J(HELP)
  s = st(); check(s['hold'] == 225 and s['ships'] == 1, tag + 'sloop: after save and reload the hold still has the merged 225', s)
  J("() => { const s = __SHIPS.V.list[0], P = __SF.P, X = __SHIPS; const q = [0, .7, -.7].map(d => X.S.toWorld(s, X.S.parts(s.kind).hold[0] - 1, d)).find(q => X.S.deckOk(s, ...q)); [P.x, P.y] = q; }")
  J("() => __SHIPS.cmd('hold')"); uid = J("() => __SHIPS.V.list[0].hold.items[0].uid")
  bad = []
  for v in ['0', '-1', '226', '']:
    J("() => __SHIPS.cmd('hold')"); field('#shiptake-%d' % uid, v); press('[data-a=shiptake][data-part]'); s = st()
    if s['hold'] != 225 or s['pack'] != 0: bad.append([v, s])
  check(not bad, tag + 'sloop: 0, -1, 226 and an empty field are refused with nothing moved', bad)
  trips, ok_trips = 0, True
  while trips < 20:
    J("() => __SHIPS.cmd('hold')"); s = st()
    if s['hold'] == 0: break
    before = s; press('[data-a=shiptake][data-part]')
    if trips == 0: press('[data-a=shiptake][data-part]')
    s = st(); moved = before['hold'] - s['hold']
    if moved <= 0 or s['pack'] != before['pack'] + moved: ok_trips = False; check(False, tag + f'sloop: trip {trips + 1} moved what fits', [before, s]); break
    ok = s['hold'] + s['pack'] + s['bank'] == 225 and len(s['uids']) == len(set(s['uids']))
    check(ok, tag + f'sloop: trip {trips + 1} took {moved} (units conserved, live ids distinct)', s)
    J("() => __C.offload()"); trips += 1
  s = st(); check(ok_trips and s['hold'] == 0 and s['bank'] == 225 and trips >= 2, tag + f'sloop: the whole cargo came ashore in {trips} legal trips', s)
  r = J("""() => { const S = __SF, P = S.P, X = __SHIPS, s = X.V.list[0]; [P.x, P.y] = X.S.boardSpot(s, 331.5, 1120.5); X.cmd('dock');
    return { ships: X.V.list.length, deed: S.SF.count(P.pack, 'shipdeed_sloop'), last: __C.last() }; }""")
  check(r['ships'] == 0 and r['deed'] == 1, tag + 'sloop: the emptied ship dry-docks back into its deed', r)
  check(not errs, tag + 'nothing throws', errs[:5])
  pg.close()

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  for w, h in [(1280, 800), (844, 390)]: run(b, w, h)
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
