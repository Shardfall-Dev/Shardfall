# Player ships, step 1 offline (UOR-6: shared/ships.js, src/ships.js, docs/design/SHIPS.md) in the built game (Playwright + Chrome).
# Checks: Bram Keelson at Kingsway Shipwrights sells ship deeds (pack then bank gold) and buys an unplaced one back; a deed places
# a ship on deep water beside the Abeerdoom quay with two keys (pack and bank) and refuses land and far spots; the plank boards
# you onto the deck, where you cannot walk off the rails and nobody ashore can walk on; the tillerman obeys the key holder's
# orders said aloud (anchor, forward, stop, turn) and ignores anyone without the key; the ship carries you and your pet; the
# hold stows and gives back; a save made aboard loads aboard with the hold; going ashore; dry-docking back into a deed (keys
# gone); a ship left idle sinks and puts you ashore; the helm bar shows only by a ship; nothing throws.
# usage: python3 tests/ships-smoke/run.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
f = os.path.abspath(args[0] if args else 'Shardfall_v0.254.html')
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1

FIND = """() => { const S = __SF, X = __SHIPS, sea = X.sea(), stand = (x, y) => S.canStand({ kind: 'pc' }, x, y);
  const sw = S.ents.find(e => e.kind === 'npc' && e.role === 'shipwright');
  for (let r = 4; r < 120; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(sw.x) + dx + .5, ly = Math.floor(sw.y) + dy + .5; if (!stand(lx, ly)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) { const pl = X.S.place(sea, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand, X.V.list); if (pl.ok) return { lx, ly, cx: lx + ox, cy: ly + oy, f: pl.f }; } }
  return null; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Mara', 'town': 'abeerdoom'}); pg.wait_for_timeout(500)
  J = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
  J("() => { for (const m of __SF.ents) if (m.kind === 'mon') m.pacified = 1e12; }")

  # 1. the shipwright: deeds for gold (pack first, then bank), bought back at 70 %
  r = J("""() => { const S = __SF, X = __SHIPS, P = S.P, sw = S.ents.find(e => e.kind === 'npc' && e.role === 'shipwright'); if (!sw) return null;
    P.x = sw.x + 1; P.y = sw.y + .6; for (const c of [P.pack, P.bank]) c.items = c.items.filter(i => i.id !== 'gold');
    P.pack.items.push({ uid: 990001, id: 'gold', qty: 5000 }); P.bank.items.push({ uid: 990002, id: 'gold', qty: 20000 });
    S.talk(sw); const panel = S.PANEL; const html = document.getElementById('panel').innerHTML;
    document.querySelector('[data-a=shipbuy][data-k=sloop]').click(); const deed = P.pack.items.find(i => i.id === 'shipdeed_sloop');
    const after = [S.SF.count(P.pack, 'gold'), S.SF.count(P.bank, 'gold')];
    document.querySelector('[data-a=shipbuy][data-k=caravel]').click(); const cv = P.pack.items.find(i => i.id === 'shipdeed_caravel');
    S.renderPanel && S.renderPanel(); const sell = document.querySelector('[data-a=shipsell][data-u="' + (cv && cv.uid) + '"]'); if (sell) sell.click();
    return { name: sw.name, panel, sloop: html.includes('Small sloop deed'), deed: !!deed, after, sold: !P.pack.items.some(i => i.id === 'shipdeed_caravel'), gold: [S.SF.count(P.pack, 'gold'), S.SF.count(P.bank, 'gold')] }; }""")
  check(r and r['panel'] == 'shipwright' and r['sloop'], f"{r and r['name']} opens the shipwright's panel with the deeds", r)
  check(r and r['deed'] and r['after'] == [0, 17500], 'a sloop deed costs 7,500: the pack\'s 5,000 first, the rest from the bank', r)
  check(r and r['sold'] and r['gold'] == [6650, 8000], 'a caravel deed (9,500) bought and sold back unplaced for 6,650', r)

  # 2. placing: refused on land and too far; beside the quay it lies on deep water with two keys
  spot = J(FIND)
  check(spot is not None, 'there is open water beside the Abeerdoom waterfront for a sloop', spot)
  r = J("""sp => { const S = __SF, X = __SHIPS, P = S.P, deed = P.pack.items.find(i => i.id === 'shipdeed_sloop');
    P.x = sp.lx; P.y = sp.ly; X.place(deed.uid, { x: sp.lx, y: sp.ly }); const land = X.V.list.length;
    X.place(deed.uid, { x: sp.cx + 30, y: sp.cy }); const far = X.V.list.length;
    X.place(deed.uid, { x: sp.cx, y: sp.cy }); const s = X.V.list[0];
    const keys = c => c.items.filter(i => i.id === 'key' && s && i.keyId === s.keyId).length;
    const tiles = []; if (s) { const rc = X.S.rect(s.kind, s.x, s.y, s.f); for (let y = Math.floor(rc[1] + .02); y <= Math.floor(rc[3] - .02); y++) for (let x = Math.floor(rc[0] + .02); x <= Math.floor(rc[2] - .02); x++) tiles.push(S.tAt(x, y)); }
    return { land, far, ok: !!s, deedGone: !P.pack.items.some(i => i.id === 'shipdeed_sloop'), keys: s ? [keys(P.pack), keys(P.bank)] : null, water: tiles.length === 21 && tiles.every(t => t === S.T.WA), anchor: s && s.anchor, locked: s && s.locked, owner: s && s.owner === P.charId }; }""", spot)
  check(r['land'] == 0 and r['far'] == 0, 'a deed is refused on land and beyond 10 paces', r)
  check(r['ok'] and r['deedGone'] and r['keys'] == [1, 1], 'the sloop is placed: deed used, one key in the pack and one at the bank', r)
  check(r['water'] and r['anchor'] and r['locked'] and r['owner'], 'she lies on 7 × 3 tiles of deep water, anchored and locked, yours', r)

  # 3. the helm bar ashore, boarding with the key, the deck's edges
  r = J("""() => { const S = __SF, X = __SHIPS, P = S.P, s = X.V.list[0]; X.tick(.05); const bar = document.getElementById('shipbar'); const ashore = bar && !bar.hidden && bar.textContent;
    const pl = [0, 1].map(i => X.S.plankAt(s, i)).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y))[0];
    const outsider = S.canStand({ kind: 'npc' }, s.x, s.y + .1) || S.canStand({ kind: 'npc' }, ...X.S.toWorld(s, 1.2, 0));
    X.cmd('board'); const on = P.ship === s.id && X.S.deckOk(s, P.x, P.y);
    const rc = X.S.rect(s.kind, s.x, s.y, s.f), off = S.canStand(P, rc[0] - .6, s.y) || S.canStand(P, s.x, rc[1] - .6), mast = S.canStand(P, s.x, s.y), deck = S.canStand(P, ...X.S.toWorld(s, -1.6, .6));
    X.tick(.05); return { ashore, outsider, on, open: s.planks.some(Boolean), unlocked: !s.locked, off, mast, deck, bar: document.getElementById('shipbar').textContent }; }""")
  check(bool(r['ashore']) and 'Board' in r['ashore'], 'by her plank the helm bar offers Board', r)
  check(not r['outsider'], 'nobody ashore can stand on her deck', r)
  check(r['on'] and r['open'] and r['unlocked'], 'Board with the key unlocks and opens the plank and puts you on deck', r)
  check(not r['off'] and not r['mast'] and r['deck'], 'aboard you cannot walk off the rails or into the mast, but the deck is yours', r)
  check('Raise anchor' in r['bar'] and 'Go ashore' in r['bar'], 'aboard with the key the helm bar has the orders, the anchor and Go ashore', r['bar'])
  r = J("""() => { const X = __SHIPS, el = document.getElementById('shipbar'), show = () => getComputedStyle(el).display, up = show(), list = X.V.list;
    X.V.list = []; X.V.bar = ''; X.tick(.05); const gone = show(); X.V.list = list; X.V.bar = ''; X.tick(.05); return { up, gone, back: show() }; }""")
  check(r['up'] != 'none' and r['gone'] == 'none' and r['back'] != 'none', 'the helm bar really leaves the screen when the ship is out of sight, and comes back with her', r)

  # 4. going ashore and back
  r = J("""() => { const S = __SF, X = __SHIPS, P = S.P, s = X.V.list[0]; X.cmd('leave'); const ashore = !P.ship && S.canStand(P, P.x, P.y) && S.tAt(Math.floor(P.x), Math.floor(P.y)) !== S.T.WA;
    X.cmd('board'); return { ashore, back: P.ship === s.id }; }""")
  check(r['ashore'] and r['back'], 'Go ashore steps you onto land by the plank; Board brings you back', r)

  # 5. the tillerman: anchor, forward, stop, turn; the ship carries you
  r = J("""() => { const S = __SF, X = __SHIPS, P = S.P, s = X.V.list[0], lines = [];
    const said = t => { S.chatSay(t); lines.push(s.say && s.say.t); };
    const p0 = [P.x, P.y, s.x, s.y]; said('Forward'); for (let i = 0; i < 10; i++) X.tick(.05); const anchored = s.x === p0[2] && s.y === p0[3];
    said('Raise anchor'); said('Forward'); said('Stop'); said('Forward'); const twice = lines.slice(2);
    const q0 = [P.x - s.x, P.y - s.y, s.x, s.y]; let moved = false, kept = true, how = null;
    for (const t of ['Forward', 'Back', 'Left', 'Right']) { said(t); for (let i = 0; i < 30; i++) X.tick(.05); const d = Math.hypot(s.x - q0[2], s.y - q0[3]);
      if (d > .5) { moved = true; how = t; kept = Math.abs(P.x - s.x - q0[0]) < 1e-6 && Math.abs(P.y - s.y - q0[1]) < 1e-6; break; } }
    for (let i = 0; i < 60 && s.cmd; i++) X.tick(.05);   // sail on until she meets something or open water lets her run
    said('Stop'); const st = [s.x, s.y]; for (let i = 0; i < 10; i++) X.tick(.05); const stopped = s.x === st[0] && s.y === st[1];
    const f0 = s.f; let turned = false; for (const t of ['Turn right', 'Turn left', 'Come about']) { said(t); if (s.f !== f0) { turned = true; break; } }
    return { anchored, lines, twice, how, turned, onDeck: X.S.deckOk(s, P.x, P.y), moved, kept, stopped, cmd: s.cmd }; }""")
  check(r['anchored'] and r['lines'][0] == 'The anchor is down, captain.', 'with the anchor down she does not move, and the tillerman says so', r)
  check(r['lines'][1] == "Anchor's up, captain." and r['twice'] == ['Aye, captain.', 'Aye, captain, we have stopped.', 'Aye, captain.'], 'Raise anchor, Forward, Stop, Forward again: the tillerman answers each (orders may repeat)', r)
  check(r['moved'] and r['kept'], f"an order under sail ({r['how']}) moves her, carrying you exactly with her", r)
  check(r['stopped'] and r['cmd'] is None, 'Stop stops her', r)
  check(r['onDeck'], 'after turning you still stand on her deck' + ('' if r['turned'] else ' (there was no room to turn here)'), r)

  # 6. only the key holder commands; the hold stows and gives back
  r = J("""() => { const S = __SF, X = __SHIPS, P = S.P, s = X.V.list[0]; const key = P.pack.items.find(i => i.id === 'key' && i.keyId === s.keyId);
    P.pack.items.splice(P.pack.items.indexOf(key), 1); X.heard('Drop anchor'); const no = s.say.t; const anchor = s.anchor; P.pack.items.push(key);
    const h = X.S.holdAt(s); P.x = h[0] - (X.S.toWorld(s, 1, 0)[0] - s.x) * .1; P.y = h[1] - (X.S.toWorld(s, 1, 0)[1] - s.y) * .1;
    const spot = X.S.boardSpot(s, h[0], h[1]); const near = [[-1.0, 0], [-1.0, .7], [-1.0, -.7]].map(([a, b]) => X.S.toWorld(s, X.S.parts(s.kind).hold[0] + a, b)).find(q => X.S.deckOk(s, q[0], q[1]));
    P.x = near[0]; P.y = near[1];
    const it = S.SF.newItem('cookedmeat', 3); P.pack.items.push(it); X.cmd('hold'); const panel = S.PANEL;
    const stow = document.querySelector('[data-a=shipstow][data-u="' + it.uid + '"]'); if (stow) stow.click(); const inHold = s.hold.items.some(i => i.id === 'cookedmeat');
    return { no, anchor, panel, inHold, uid: it.uid }; }""")
  check(r['no'] == 'I take my orders from the captain.' and r['anchor'] is False, 'without the key the tillerman takes no orders', r)
  check(r['panel'] == 'shiphold' and r['inHold'], 'by the hatch the hold opens and takes what you stow', r)
  # 2026-12-27: a body on the deck beside you is what Interact opens (the hatch and planks of a sloop are always in reach); emptied, the hold again
  r = J("""() => { const S = __SF, P = S.P, id = q => q && q.name, cont = { items: [S.SF.newItem('gold', 9)], ver: 0 };
    const jr = P.pack.items.find(i => i.id === 'journal'); S.openPanel && S.openPanel('shiphold'); const noStow = !jr || !document.querySelector('[data-a=shipstow][data-u="' + jr.uid + '"]');
    const e = { kind: 'corpse', id: 999001, name: 'a drowned body', x: P.x + .3, y: P.y, cont, expires: S.GT + 900, t0: S.GT, sect: 0 }; S.ents.push(e);
    P.sel = null; S.closePanel(); S.interact(); const opened = P.opening && S.PANEL !== 'shiphold' ? id(P.sel) : null; P.opening = 0; cont.items.length = 0; P.sel = null; P.lootOpen = null; S.closePanel(); S.interact(); const then = S.PANEL;
    S.ents.splice(S.ents.indexOf(e), 1); return { opened, then, noStow }; }""")
  check(r['opened'] == 'a drowned body' and r['then'] == 'shiphold', 'a body on deck comes before the hold under your feet, an emptied one does not', r)
  check(r['noStow'], 'the hold does not offer to stow the skill journal, which never leaves you', r)

  # 7. a save made aboard loads aboard, with the hold
  J("() => __SF.save()")
  pg.reload(); pg.wait_for_timeout(400); pg.wait_for_selector('[data-c=cont]', timeout=10000); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P'); pg.wait_for_timeout(400)
  r = J("""() => { const S = __SF, X = __SHIPS, P = S.P, s = X.V.list[0]; if (!s) return null;
    const take = () => { X.cmd('hold'); const b = document.querySelector('[data-a=shiptake]'); if (b) b.click(); };
    const aboard = P.ship === s.id && X.S.deckOk(s, P.x, P.y), hold = s.hold.items.map(i => i.id + ':' + i.qty); take();
    return { aboard, hold, back: S.SF.count(P.pack, 'cookedmeat') >= 3 && !s.hold.items.length, anchor: s.anchor }; }""")
  check(r and r['aboard'], 'a save made aboard loads aboard her deck', r)
  check(r and r['hold'] == ['cookedmeat:3'] and r['back'], 'the hold came back with the save, and Take gives it back', r)

  # 8. dry dock: back to the quay, haul her out into a deed (keys are no use now)
  r = J("""sp => { const S = __SF, X = __SHIPS, P = S.P, s = X.V.list[0]; s.x = sp.cx; s.y = sp.cy; s.f = sp.f; s.cmd = null; const q = X.S.boardSpot(s, sp.lx, sp.ly); P.x = q[0]; P.y = q[1]; P.ship = s.id;
    const kid = s.keyId; X.cmd('dock'); const keys = [P.pack, P.bank].reduce((n, c) => n + c.items.filter(i => i.id === 'key' && i.keyId === kid).length, 0);
    return { gone: !X.V.list.length, deed: P.pack.items.some(i => i.id === 'shipdeed_sloop'), keys, ashore: !P.ship && S.canStand(P, P.x, P.y) }; }""", spot)
  check(r['gone'] and r['deed'] and r['keys'] == 0 and r['ashore'], 'Dry-dock beside the quay: the ship becomes her deed again, you step ashore, her keys go', r)

  # 9. a ship left idle sinks and puts you ashore; the helm bar goes
  r = J("""sp => { const S = __SF, X = __SHIPS, P = S.P, deed = P.pack.items.find(i => i.id === 'shipdeed_sloop'); P.x = sp.lx; P.y = sp.ly; X.place(deed.uid, { x: sp.cx, y: sp.cy }); const s = X.V.list[0];
    X.cmd('board'); const on = P.ship === s.id; s.used = S.GT - 8.5 * 86400; X.V.wearAt = 0; X.tick(.05); const worn = X.S.condition(s, S.GT);
    s.used = S.GT - 9.1 * 86400; X.V.wearAt = 0; X.tick(.05); X.tick(.05); const bar = document.getElementById('shipbar');
    return { on, worn, sunk: !X.V.list.length, ashore: !P.ship && S.canStand(P, P.x, P.y), bar: !bar || bar.hidden }; }""", spot)
  check(r['on'] and r['worn'] == 'in danger of sinking', 'after 8 idle days she is in danger of sinking', r)
  check(r['sunk'] and r['ashore'] and r['bar'], 'after 9 she sinks; you are put ashore and the helm bar goes', r)

  # 10. QA-009 (#434): sinking far out at sea, with no land within 40, puts you ashore beside the nearest shrine, never in the sea
  r = J("""sp => { const S = __SF, X = __SHIPS, P = S.P, sea = X.sea(), land = (x, y) => S.canStand({ kind: 'pc' }, x, y); let deep = null;
    for (let y = 20; y < sea.H - 20 && !deep; y += 37) for (let x = 20; x < sea.W - 20 && !deep; x += 37) { const cx = x + .5, cy = y + .5; if (!X.S.clearRefusal(sea, 'sloop', cx, cy, 0, []) && !X.S.landNear(cx, cy, 42, land)) deep = [cx, cy]; }
    if (!deep) return { deep: null };
    const deed = S.SF.newItem('shipdeed_sloop', 1); P.pack.items.push(deed); P.x = sp.lx; P.y = sp.ly; X.place(deed.uid, { x: sp.cx, y: sp.cy }); const s = X.V.list[0]; X.cmd('board');
    s.x = deep[0]; s.y = deep[1]; s.f = 0; const q = X.S.boardSpot(s, s.x, s.y); P.x = q[0]; P.y = q[1]; P.ship = s.id;
    s.used = S.GT - 9.1 * 86400; X.V.wearAt = 0; X.tick(.05);
    const sh = S.SHRINES.reduce((b, h) => Math.hypot(h.x - P.x, h.y - P.y) < Math.hypot(b.x - P.x, b.y - P.y) ? h : b);
    return { deep, sunk: !X.V.list.length, ashore: !P.ship && land(P.x, P.y), shrine: Math.round(Math.hypot(sh.x - P.x, sh.y - P.y)) }; }""", spot)
  check(r.get('deep') and r['sunk'] and r['ashore'] and r['shrine'] <= 9, 'QA-009: sinking far out at sea puts you ashore beside the nearest shrine', r)

  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
