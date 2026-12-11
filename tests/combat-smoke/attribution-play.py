# Batch 03 Stage 2 play-test with real controls (desktop, mouse and keyboard, the real-time game loop):
#  1. B03-007: Hale's yard drill is active; a bow shot is loosed at a rat with the Attack button, and the sword is equipped from the
#     backpack by mouse while the arrow is in the air. The rat dies to the arrow; the drill must not count it (bow kill, not steel).
#  2. control: the same rat drill by the sword, by mouse and the Attack button, counts.
#  3. B03-010: the archer dies while the arrow is in the air: the rat lives, the bow is untouched, nothing is credited to the ghost.
# usage: python3 tests/combat-smoke/attribution-play.py Shardfall_vX.html [/path/to/chrome]   (screenshots in $COMBAT_SHOTS)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = os.environ.get('COMBAT_SHOTS', '/tmp/combat-shots'); os.makedirs(shots, exist_ok=True)
errs, bad, out = [], [], {}
def check(c, m):
  if not c: bad.append(m)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 800})
  pg.add_init_script("addEventListener('DOMContentLoaded', () => { try { const S = window.__SF && window.__SF.SETTINGS; if (S && S.bagStyle === undefined) { S.bagStyle = 'grid'; localStorage.setItem('shardfall.settings', JSON.stringify(S)); } } catch (e) { } })")
  pg.on('pageerror', lambda e: errs.append(str(e)))
  ev = lambda js: pg.evaluate(js)
  shot = lambda n: pg.screenshot(path=os.path.join(shots, n))
  pg.goto('file://' + f); pg.wait_for_timeout(500); ev('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.locator('[data-c=new]').first.click(); pg.fill('#ccn', 'Ash')
  for _ in range(3): pg.locator('[data-c=next]').first.click(); pg.wait_for_timeout(200)
  pg.locator('[data-c=go]').first.click(); pg.wait_for_timeout(1200)
  ev("__SF.P.greenhand = SF_GREENHAND.veteran()")   # full-loot rules: a veteran, not a Greenhand (tests/greenhand-smoke)
  # setup a GM would do: open wild ground, no wild creatures, Hale's drill on the rat step, a bow, arrows and a sword in the pack
  ev("""() => { const S = __SF, P = S.P, SF = S.SF;
    let spot = null; for (let k = 0; k < 2000 && !spot; k++) { const x = 120 + (k % 40) * 4, y = 230 + Math.floor(k / 40) * 2; let ok = true; for (let dx = -8; dx <= 8 && ok; dx++) for (let dy = -8; dy <= 8; dy++) if (S.BLK[S.tAt(x + dx, y + dy)] || S.tAt(x + dx, y + dy) === S.T.WA || S.protAt(x + dx, y + dy)) { ok = false; break; } if (ok) spot = [x, y]; }
    P.x = spot[0] + .5; P.y = spot[1] + .5; for (const sp of S.SPAWNS || []) sp.next = 1e9;
    for (const e of S.ents.slice()) if (e.kind === 'mon' || (e.kind === 'ally')) { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); }
    S.MON.rat.dmg = [0, 0]; S.MON.rat.aggro = 0; S.MON.rat.speed = 0;
    const q = S.Q; q.guild = q.guild || {}; q.guild.BW1 = { s: 'active', p: [], at: S.GT };
    P.base.str = P.str = 100; P.base.dex = P.dex = 100; P.stam = 100; P.hp = SF.maxHp(P); P.skills.archery.v = 800; P.skills.swordsmanship.v = 800;
    for (const it of P.pack.items.slice()) if (SF.ITEMS[it.id].wpn) SF.removeQty(P.pack, it.id, 99);
    if (P.equip.weapon) S.ACT.uneq({ s: 'weapon' });
    for (const id of ['shortbow', 'sword']) SF.addItem(P.pack, SF.newItem(id, 1, { cond: 100, maxc: 100, omax: 100 })); SF.addItem(P.pack, SF.newItem('arrow', 10)); }""")
  rat = lambda: "(() => { const S = __SF; return S.ents.filter(e => e.kind === 'mon' && e.type === 'rat' && !e.gone)[0] || null; })()"
  def put_rat(dx):
    ev(f"""() => {{ const S = __SF, P = S.P, d = S.MON.rat; delete S.TUT_PRACTICE.yard;   // switch the drill's own ticker off so it neither removes this practice rat nor raises more
      for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'corpse') {{ e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); }}
      S.ents.push({{ kind: 'mon', type: 'rat', quest: 'yard', name: d.n, x: P.x + {dx}, y: P.y, hp: 1, max: 1, state: 'idle', home: {{ x: P.x + {dx}, y: P.y }}, sect: 0, ward: 0, id: 99000 + Math.floor(Math.random() * 999), speed: 0 }}); }}""")
  def open_bag():
    for _ in range(4):
      if ev("() => __SF.PANEL_K") == 'bag' and pg.locator('.bagcell').count() > 0: return
      pg.keyboard.press('b'); pg.wait_for_timeout(300)
    ev("() => __SF.openPanel('bag')"); pg.wait_for_timeout(300)
  def equip_from_bag(item_id):   # the bag cell of the first carried item with this id (Grid bag: one tile per item, in pack order)
    i = ev(f"() => __SF.P.pack.items.findIndex(it => it.id === '{item_id}')"); names = ev("() => [...document.querySelectorAll('.bagcell')].map(c => c.textContent.trim())")
    want = ev(f"() => __SF.SF.itemName(__SF.P.pack.items.find(it => it.id === '{item_id}'))")
    cell = pg.locator('.bagcell').nth(names.index(want) if want in names else i); cell.click(); pg.locator('#ipop [data-a=equip]').first.wait_for(state='visible', timeout=3000)
    pg.locator('#ipop [data-a=equip]').first.click()
  def click_ent():   # a click on the rat selects it (a click on a busy frame can be lost: click again)
    for _ in range(4):
      xy = ev(f"(() => {{ const e = {rat()}; return e ? __SF.screenOf(e) : null; }})()")
      if not xy: return False   # no rat to click (removed by something else): the scenario's own check reports it instead of a crash
      pg.mouse.click(xy['x'], xy['y'] - 12); pg.wait_for_timeout(200)
      if ev("() => !!(__SF.P.sel && __SF.P.sel.type === 'rat')"): return True
    return False
  def attack_with_bow():   # select the rat, press Attack (Space), wait until exactly one arrow leaves the pack
    click_ent(); ev("() => { __SF.P.movedAt = -99; }"); pg.keyboard.press('Space')
    for _ in range(160):
      if ev("() => __SF.SF.count(__SF.P.pack, 'arrow')") < a0[0]: return True
      pg.wait_for_timeout(25)
    return False
  # 1. B03-007 by the controls
  open_bag(); equip_from_bag('shortbow'); pg.wait_for_timeout(2300); pg.keyboard.press('Escape')   # the swap lock and the reload pass
  out['bowInHand'] = ev("() => __SF.W.id")
  # Determinism: the arrow's flight is stretched (default 1 s of game time) so the mouse swap always fits inside it, even on a loaded CI runner
  # where the click-through takes longer than a second; and the hit roll is forced, so the 1-hp rat cannot be missed. Same assertions as before.
  FLIGHT = 10.0; flight0 = ev("() => __SF.SF.ARCHERY.flight"); ev(f"() => {{ __SF.SF.ARCHERY.flight = {FLIGHT}; __SF.setRng(() => 0.0001); }}")
  put_rat(6); a0 = [ev("() => __SF.SF.count(__SF.P.pack, 'arrow')")]
  fired = attack_with_bow(); t_rel = ev("() => __SF.GT")
  open_bag(); equip_from_bag('sword'); t_eq = ev("() => __SF.GT"); alive_at_swap = ev(f"() => !!{rat()}"); swapped = ev("() => __SF.W.id"); shot('attr-1-swap-in-flight.png')
  try: pg.wait_for_function(f"() => !{rat()}", timeout=30000)   # the arrow lands FLIGHT s after release; wait for that, not a fixed pause
  except Exception: pass
  ev("() => __SF.setRng(null)")
  out['arrowThenSword'] = {'fired': fired, 'swappedBeforeImpact': alive_at_swap and (t_eq - t_rel) < FLIGHT, 'inHand': swapped, 'ratDead': ev(f"() => !{rat()}"), 'drill': ev("() => __SF.gq('BW1').p[1] || 0"),
    'log': ev("() => __SF.LOG.slice(-4).map(l => l.t)")}
  check(fired and out['arrowThenSword']['swappedBeforeImpact'] and out['arrowThenSword']['ratDead'] and out['arrowThenSword']['drill'] == 0, 'a bow kill landing after a swap to the sword does not count for the sword drill')
  # 2. control: the sword itself, by click and Attack
  pg.keyboard.press('Escape'); pg.wait_for_timeout(2300); put_rat(1); click_ent(); pg.keyboard.press('Space')
  for i in range(80):   # a slow runner can miss the first swing or lose the first click: swing again every second
    if ev(f"() => !{rat()}"): break
    if i % 10 == 9: pg.keyboard.press('Space')
    pg.wait_for_timeout(100)
  out['swordKill'] = {'ratDead': ev(f"() => !{rat()}"), 'drill': ev("() => __SF.gq('BW1').p[1] || 0")}; shot('attr-2-sword-kill.png')
  check(out['swordKill']['ratDead'] and out['swordKill']['drill'] == 1, 'a sword kill counts for the drill')
  # 3. B03-010: the archer dies with the arrow in the air
  ev("() => { const P = __SF.P; P.armed = false; }"); open_bag(); equip_from_bag('shortbow'); pg.wait_for_timeout(2300); pg.keyboard.press('Escape')
  put_rat(6); a0 = [ev("() => __SF.SF.count(__SF.P.pack, 'arrow')")]
  fired = attack_with_bow(); bow_cond = ev("() => __SF.P.equip.weapon && __SF.P.equip.weapon.cond"); bow_uid = ev("() => __SF.P.equip.weapon && __SF.P.equip.weapon.uid")
  sk0 = ev("() => [__SF.P.skills.tactics.v, __SF.P.skills.anatomy.v]")
  ev("() => __SF.damagePlayer(1e6, null, 'phys')"); pg.wait_for_timeout(1500); shot('attr-3-archer-died.png')
  out['archerDies'] = {'fired': fired, 'ghost': ev("() => !!__SF.P.ghost"), 'ratAlive': ev(f"() => !!{rat()} && {rat()}.hp === 1"),
    'bowUntouched': ev(f"() => {{ const body = __SF.ents.find(e => e.kind === 'corpse' && e.mine); const it = body && body.cont.items.find(i => i.uid === {json.dumps(bow_uid)}); return !!it && it.cond === {bow_cond}; }}"),
    'noGain': ev("() => [__SF.P.skills.tactics.v, __SF.P.skills.anatomy.v]") == sk0}
  check(all(out['archerDies'].values()), 'an arrow whose archer died in flight is lost: the rat lives, the bow on the body is untouched, no gains')
  ev(f"() => {{ __SF.SF.ARCHERY.flight = {flight0}; }}")
  b.close()
bad += [f'page error: {e}' for e in errs]
print(('ok   ' if not bad else 'FAIL ') + 'attribution play-test: ' + json.dumps(out)); [print('     ' + x) for x in bad]
sys.exit(1 if bad else 0)
