# Browser checks for line of sight, driven through real pointer, touch and key events (desktop mouse and phone touch sizes):
# a held spell, a bow shot, the Attack button's aim assist and the Q target cycle must all be refused behind a wall and work in the
# open; the same wall is then checked as a real building wall found in the world, not only a tile placed by the test.
# usage: python3 tests/los-smoke/run.py Shardfall_vX.Y.html [/path/to/chrome]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.120.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)})'))
    if not ok: fails.append(msg)

# an open 15x15 stretch; calm world; a stationary, harmless, tough boar `dx` tiles east of the player; a mage with reagents; a bow
SETUP = """(o) => { const S = __SF, P = S.P, SF = S.SF; let spot = o.spot; S.ACT.cancel();
  if (!spot) for (let k = 0; k < 4000 && !spot; k++) { const x = 120 + (k % 40) * 4, y = 230 + Math.floor(k / 40) * 2; let ok = true;
    for (let dx = -7; dx <= 7 && ok; dx++) for (let dy = -7; dy <= 7; dy++) { const t = S.tAt(x + dx, y + dy); if (S.BLK[t] || t === S.T.WA || t === S.T.SH || S.protAt(x + dx + .5, y + dy + .5) || S.levelAt(x + dx, y + dy)) { ok = false; break; } }
    if (ok) spot = [x, y]; }
  if (!spot) return null; P.x = spot[0] + .5; P.y = spot[1] + .5; P.hp = SF.maxHp(P); P.ghost = false;
  for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'npc') { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); }
  for (const sp of S.SPAWNS || []) sp.next = 1e9;
  S.MON.boar.dmg = [0, 0]; S.MON.boar.aggro = 0; S.MON.boar.speed = 0;
  const d = S.MON.boar, b = { kind: 'mon', type: 'boar', name: d.n, x: P.x + o.dx, y: P.y, hp: 100000, max: 100000, state: 'idle', home: { x: P.x + o.dx, y: P.y }, sect: 0, ward: 0, id: 97000, speed: 0 };
  S.ents.push(b); P.sel = null; P.armed = false; P.war = false; P.held = null; P.prep = null; P.spellReadyAt = 0;
  P.base.str = P.str = 100; P.base.dex = P.dex = 100; P.skills.magery.v = 1000; P.skills.archery.v = 1000; P.stam = 100; P.mana = 200;
  for (const id of ['magery.05', 'magery.22']) for (const r of SF.SPELL[id].regs) SF.addItem(P.pack, SF.newItem(r, 20));
  S.setRng(() => .01); S.update(.05); S.render(); return spot; }"""
WALL = "(o) => { const S = __SF; const x = Math.floor(__SF.P.x + o.at), y = Math.floor(__SF.P.y); window.__wall = [x, y, S.tAt(x, y)]; S.tSet(x, y, S.T.WL); S.update(.05); S.render(); }"
UNWALL = "() => { const S = __SF, w = window.__wall; S.tSet(w[0], w[1], w[2]); S.update(.05); S.render(); }"
SCR = "() => { const S = __SF, b = S.ents.find(e => e.id === 97000), s = S.screenOf(b); return [s.x, s.y - S.MON.boar.h * .5 / S.CAM.f, b.hp]; }"
LASTLOG = "() => __SF.LOG.filter(l => !/^Deed done/.test(l.t)).slice(-3).map(l => l.t).join(' | ')"

def run_view(b, label, viewport, touch, real):
    ctx = b.new_context(viewport=viewport, is_mobile=touch, has_touch=touch, device_scale_factor=1); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(label + ': ' + str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Sight', 'template': 'mage'}); pg.wait_for_timeout(1000); ev = pg.evaluate
    if touch: ev("() => { const st = document.createElement('style'); st.textContent = '#abar{visibility:hidden!important}'; document.head.appendChild(st); }")   # the phone action bar (controls C12) sits over the creature 4-6 tiles east; this suite tests line of sight, not the HUD
    def tap(x, y):
        if touch: pg.touchscreen.tap(x, y)
        else: pg.mouse.click(x, y)
        pg.wait_for_timeout(120)
    def press(sel):
        if touch: pg.tap(sel)
        else: pg.click(sel)
        pg.wait_for_timeout(120)
    def sim(sec):   # the page keeps its own clock; step the simulation so a wait is game time, not wall time
        ev("(s) => { for (let i = 0; i < Math.round(s / .05); i++) __SF.update(.05); __SF.render(); }", sec)
    def scene(spot, dx, wall_at=None):
        s = ev(SETUP, {'spot': spot, 'dx': dx}); check(s is not None, f'{label}: found open ground'); sim(.1)
        if wall_at is not None: ev(WALL, {'at': wall_at})
        return s
    def hold_spell():
        ev("() => { const S = __SF; S.castSlot('magery.05'); }"); sim(1.2)
        h = ev("() => { const h = __SF.P.held; return h && h.sp.id; }"); check(h == 'magery.05', f'{label}: the spell is prepared and held', h)
    # --- a held spell: behind a wall, then in the open --------------------------------------------------------------------------------
    scene(None, 4, wall_at=2)
    x, y, hp0 = ev(SCR); check(0 < x < viewport['width'] and 0 < y < viewport['height'], f'{label}: the target is on screen', [x, y])
    hold_spell(); tap(x, y); sim(1.2)
    held = ev("() => !!__SF.P.held"); hp1 = ev(SCR)[2]
    check(held and hp1 == hp0, f'{label}: a spell tapped at a creature behind a wall is refused, still held, no damage', [held, hp0, hp1])
    check('No line of sight' in ev(LASTLOG), f'{label}: the player is told there is no line of sight', ev(LASTLOG))
    ev(UNWALL); ev('() => __SF.setRng(() => .99)'); x, y, _ = ev(SCR); tap(x, y); sim(1.5)
    check(not ev("() => !!__SF.P.held") and ev(SCR)[2] < hp0, f'{label}: the same tap in the open releases the spell and hurts the creature', [ev("() => !!__SF.P.held"), ev(SCR)[2], hp0, ev(LASTLOG)])
    # --- a ground spell (Blink Step) is refused behind a wall too: tap the ground beyond it -------------------------------
    scene(None, 4, wall_at=2); ev("() => { __SF.P.held = null; }")
    ev("() => { const S = __SF, SF = S.SF; SF.addItem(S.P.pack, SF.newItem(SF.SPELL['magery.22'].scroll, 1)); S.castSlot('magery.22', { scroll: true }); }"); sim(1.5)
    h = ev("() => { const h = __SF.P.held; return h && h.sp.id; }") or ev("() => __SF.LOG.slice(-2).map(l => l.t).join(' | ')")
    if h == 'magery.22':
        sp = ev("() => { const S = __SF, P = S.P, g = S.screenOf({ x: P.x + 3.2, y: P.y }); return [g.x, g.y, !!S.AIM]; }")
        tap(sp[0], sp[1]); sim(.3)
        check(ev("() => !!__SF.P.held") and 'No line of sight' in ev(LASTLOG), f'{label}: a ground-targeted spell behind a wall is refused and stays held', ev(LASTLOG))
        ev(UNWALL); tap(sp[0], sp[1]); sim(.3)
        check(not ev("() => !!__SF.P.held"), f'{label}: the same ground tap in the open releases it')
    else: check(False, f'{label}: magery.22 prepared for the ground-target check', h)
    # --- a bow: select by tap, shoot with the Attack button -----------------------------------------------------------------------------
    scene(None, 5, wall_at=2); ev("() => { const S = __SF, SF = S.SF, P = S.P; const it = SF.newItem('shortbow', 1, { cond: 100, maxc: 100, omax: 100 }); SF.addItem(P.pack, it); S.ACT.equip({ u: it.uid }); SF.addItem(P.pack, SF.newItem('arrow', 20)); S.update(.05); S.render(); }")
    arrows = lambda: ev("() => __SF.SF.count(__SF.P.pack, 'arrow')"); a0 = arrows(); x, y, hp0 = ev(SCR)
    tap(x, y); check(ev("() => __SF.P.sel && __SF.P.sel.id") == 97000, f'{label}: a tap selects the creature even behind the wall')
    press('#b-atk'); sim(3)
    check(arrows() == a0 and ev(SCR)[2] == hp0, f'{label}: Attack with a bow behind a wall spends no arrow and does no damage', [a0, arrows(), hp0, ev(SCR)[2]])
    ev(UNWALL); sim(.2)
    if not ev("() => __SF.P.armed"): press('#b-atk')
    sim(4); check(arrows() < a0 and ev(SCR)[2] < hp0, f'{label}: in the open the bow shoots and hits', [a0, arrows(), hp0, ev(SCR)[2]])
    # --- aim assist: Attack with nothing selected picks only a creature in sight ------------------------------------------------------
    scene(None, 5, wall_at=2); ev("() => { const S = __SF; S.P.armed = false; S.P.sel = null; }"); press('#b-atk'); sim(.3)
    check(ev("() => __SF.P.sel") is None, f'{label}: Attack picks no target that is behind a wall')
    ev("() => { __SF.P.armed = false; __SF.P.war = false; }"); ev(UNWALL); sim(.2); press('#b-atk'); sim(.3)
    check(ev("() => __SF.P.sel && __SF.P.sel.id") == 97000, f'{label}: Attack picks the creature once the way is clear')
    # --- Q cycles only through creatures in sight (keyboard, so desktop only) ---------------------------------------------------------
    if not touch:
        scene(None, 5, wall_at=2); ev("() => { __SF.P.sel = null; }"); pg.keyboard.press('q'); pg.wait_for_timeout(120)
        check(ev("() => __SF.P.sel") is None and 'No hostile in sight' in ev(LASTLOG), f'{label}: Q finds nothing behind a wall (C8 wording: "No hostile in sight")', ev(LASTLOG))
        ev(UNWALL); pg.keyboard.press('q'); pg.wait_for_timeout(120)
        check(ev("() => __SF.P.sel && __SF.P.sel.id") == 97000, f'{label}: Q selects the creature in the open')
    # --- a real building wall from the world (nothing placed by the test): refused across it, allowed on the same side ---------------
    if real is None: check(False, f'{label}: found a one-tile building wall in the world')
    else:
        scene(real, 6); x, y, hp0 = ev(SCR); check(0 < x < viewport['width'] and 0 < y < viewport['height'], f'{label}: the creature across the real wall is on screen', [x, y])
        hold_spell(); tap(x, y); sim(1.2)
        check(ev("() => !!__SF.P.held") and ev(SCR)[2] == hp0 and 'No line of sight' in ev(LASTLOG), f'{label}: a spell across a real building wall is refused', ev(LASTLOG))
        ev("() => { const S = __SF, b = S.ents.find(e => e.id === 97000); b.x = S.P.x + 2.5; b.home = { x: b.x, y: b.y }; S.update(.05); S.render(); S.setRng(() => .99); }"); x, y, _ = ev(SCR); tap(x, y); sim(1.5)
        check(not ev("() => !!__SF.P.held") and ev(SCR)[2] < hp0, f'{label}: the same spell at a creature on this side of the wall lands', [ev(SCR)[2], hp0, ev(LASTLOG)])
    ctx.close()

def real_wall(b):
    """Find a one-tile building wall in the real world with open ground two tiles each side, stand on one side, put a creature on the other."""
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('wall: ' + str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Sight', 'template': 'mage'}); pg.wait_for_timeout(1000)
    spot = pg.evaluate("""() => { const S = __SF, T = S.T; let best = null;
      for (let y = 4; y < S.GH - 4 && !best; y++) for (let x = 4; x < S.GW - 4 && !best; x++) {
        if (S.tAt(x, y) !== T.WL || S.levelAt(x, y)) continue; const ok = (xx, yy) => { const t = S.tAt(xx, yy); return !S.BLK[t] && t !== T.WA && t !== T.SH && !S.levelAt(xx, yy); };
        if (ok(x - 1, y) && ok(x - 2, y) && ok(x - 3, y) && ok(x + 1, y) && ok(x + 2, y) && ok(x + 3, y) && S.tAt(x, y - 1) === T.WL && S.tAt(x, y + 1) === T.WL) best = [x - 3, y]; }
      return best; }""")
    ctx.close(); return spot

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    real = real_wall(b); print('real wall spot', real)
    run_view(b, 'desktop', {'width': 1280, 'height': 800}, False, real)
    run_view(b, 'phone', {'width': 844, 'height': 390}, True, real)
    b.close()
check(not errs, 'no page errors', errs)
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
