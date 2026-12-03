# SF-QA-024 (creature loot persistence) in the real game (Playwright + Chrome):
#   python3 tests/loot-smoke/steal_persist.py Shardfall_v0.114.html [/path/to/chrome]   (tests/loot-smoke/run.py runs it too)
# A world creature (spawned by its spawner, so the save keeps it) is selected, snooped and robbed through the real target-frame and
# snoop-panel buttons, the game saves the normal way, the page is reloaded and Continue is pressed. The same creature (same actor
# id) must come back with what is left in its pack: whole theft stays empty, partial theft keeps exactly the rest (same uids),
# snooping alone keeps the same pack, an untouched creature still rolls fresh loot, and nothing stolen comes back on its body.
# Setup only (no shortcut through the mechanic): the player is moved beside each creature, given the skills, and the dice are fixed.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.__raf = raf; window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:900]))
  if not c: fails.append(msg)
# in the page: pick four calm world creatures that carry a pack (HUMANOID: Snoop and Steal are offered), keep them calm
HELP = """() => { const S = __SF, P = S.P; window.__T = {
  step(sec) { for (let i = 0; i < Math.round(sec / .05); i++) { S.update(.05); P.hp = S.SF.maxHp(P);   // setup: nothing nearby fights during the test
    for (const m of S.ents) if (m.kind === 'mon' && !m.gone && Math.hypot(m.x - P.x, m.y - P.y) < 30) { if (m.target === P) m.target = null; if (m.state !== 'idle' && !m.target) m.state = 'idle'; m.pacified = S.GT + 99; }
    const ids = new Set(__T.ids || []); for (const e of S.ents) if (e.target && ids.has(e.target.actorId)) e.target = null;   // nobody else attacks the test's creatures
    for (const id of ids) { const m = __T.by(id); if (m) { m.target = null; m.state = 'idle'; m.speed = 0; m.hp = m.max; } } } },
  by(id) { return S.ents.find(e => e.kind === 'mon' && e.actorId === id && !e.gone && !e.dead) || null; },
  sum(items) { return items.reduce((a, i) => a + i.qty, 0); },
  rows(items) { return items.map(i => [i.uid, i.id, i.qty]).sort((a, b) => a[0] - b[0]); },
  beside(m) { P.hidden = false; P.cdA = {}; P.task = null;   // a free spot 1 m away with line of sight (a fixed west spot sometimes stood behind a wall: "No line of sight")
    for (let a = 0; a < 16; a++) { const x = m.x - Math.cos(a / 8 * Math.PI), y = m.y - Math.sin(a / 8 * Math.PI); if (!S.canStand(P, x, y)) continue; P.x = x; P.y = y; if (S.los(P, m)) return; }
    P.x = m.x - 1; P.y = m.y; },
  select(m) { P.sel = m; S.refreshHud(); }, }; }"""
SETUP = """() => { const S = __SF, P = S.P; P.hp = 999; for (const k of ['stealing', 'snooping']) P.skills[k].v = 1000;
  S.setRng(() => 0);   // every steal and snoop roll succeeds and nobody notices: the test is about what is saved, not the odds
  const types = ['bandit', 'smuggler', 'orc', 'lizardman', 'captain'];
  const pool = S.ents.filter(e => e.kind === 'mon' && types.includes(e.type) && e.sp && e.actorId && !e.gone && !e.dead && !e.pack2 && !e.raid && !(e.carryN > 0) && e.hp > 0);
  const pick = []; for (const m of pool) if (pick.length < 5 && pick.every(o => Math.hypot(o.x - m.x, o.y - m.y) > 12)) pick.push(m);
  __T.ids = pick.map(m => m.actorId); return { n: pool.length, ids: __T.ids, types: pick.map(m => m.type) }; }"""
# snoop with the creature selected and the Abilities window's Snooping button (Use acts on the selection); steal through the snoop panel's Steal buttons (one item each)
SNOOP = """id => { const S = __SF, P = S.P, m = __T.by(id); __T.beside(m); __T.select(m); S.openPanel('abilities'); const b = document.querySelector('#panel [data-a=abil][data-id=snoop]');
  if (!b) return { err: 'no Snoop button' }; b.click(); __T.step(.1); const pan = S.PANEL; const btns = [...document.querySelectorAll('#panel [data-a=stealit]')].map(x => +x.dataset.u);
  return { pan, btns, pack: m.pack2 ? __T.rows(m.pack2.items) : null }; }"""
STEAL = """([id, uid]) => { const S = __SF, P = S.P, m = __T.by(id); const b = document.querySelector('#panel [data-a=stealit][data-u="' + uid + '"]'); if (!b) return { err: 'no Steal button for ' + uid };
  P.cdA = {}; b.click(); const task = P.task && P.task.kind; __T.step(1.3); S.renderPanel && S.renderPanel(); return { task, gone: !!(m.gone || m.dead), log: S.LOG.slice(-3).map(l => l.t), left: m.pack2 ? __T.rows(m.pack2.items) : null }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 1280, 'height': 720}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(400)
  pg.evaluate(HELP); r = pg.evaluate(SETUP)
  check(len(r['ids']) == 5, f"five calm world creatures that carry a pack ({', '.join(r['types'])}; {r['n']} in the world)", r)
  whole, part, peek, fresh, dies = r['ids']
  # 1. whole theft: snoop, then steal until the pack is empty
  s = pg.evaluate(SNOOP, whole)
  check(s.get('pan') == 'snoop' and s['btns'] and s['pack'], 'the Abilities window\'s Snooping button opens the creature\'s pack with Steal buttons', s)
  for _ in range(120):   # with the dice fixed low each steal takes one unit of a stack
    left = pg.evaluate("id => { const m = __T.by(id); return m.pack2.items.filter(i => __SF.SF.ITEMS[i.id].trade).map(i => i.uid); }", whole)
    if not left: break
    pg.evaluate(SNOOP, whole); pg.evaluate(STEAL, [whole, left[0]])
  w0 = pg.evaluate("id => { const m = __T.by(id); return { left: m.pack2.items.length, purse: m.purse } }", whole)
  check(w0['left'] == 0, 'whole theft through the Steal buttons empties the pack', w0)
  # 2. partial theft: one item out of a pack of several
  s = pg.evaluate(SNOOP, part); before = s['pack']
  st = pg.evaluate(STEAL, [part, s['btns'][0]])
  check(st.get('task') == 'steal' and st['left'] is not None and sum(x[2] for x in st['left']) < sum(x[2] for x in before), 'one Steal takes from the pack (a steal task, the pack is smaller)', [before, st])
  part_left = st['left']
  # 3. snoop only: the pack is rolled and seen, nothing taken
  s = pg.evaluate(SNOOP, peek); peek_pack = s['pack']
  check(peek_pack, 'snooping alone rolls the pack it shows', s)
  # 4. the fourth creature is never touched: no pack is rolled
  t = pg.evaluate("id => !!__T.by(id).pack2", fresh)
  check(not t, 'an untouched creature has no rolled pack', t)
  # 5. robbed, then killed before the save: its body (creature remains, saved since v0.43) holds only what was left
  s = pg.evaluate(SNOOP, dies); st = pg.evaluate(STEAL, [dies, s['btns'][0]]); dies_left = st['left']
  d = pg.evaluate("""id => { const S = __SF, m = __T.by(id); S.killMon(m, S.P); const c = S.ents.filter(e => e.kind === 'corpse' && e.mon === m.type && Math.hypot(e.x - m.x, e.y - m.y) < .1).pop();
    const L = new Set(Object.keys(S.MON[m.type].loot)); return { xy: [c.x, c.y], items: c.cont.items.filter(i => L.has(i.id) && !i.magic).map(i => [i.uid, i.id, i.qty]).sort((a, b) => a[0] - b[0]) }; }""", dies)
  dies_xy = d['xy']; d = d['items']
  check(d == dies_left, 'a robbed creature killed before the save leaves a body with exactly the rest of its pack', [d, dies_left])
  pg.evaluate("() => __SF.closePanel && __SF.closePanel()")
  # save the normal way (the autosave call), check the save holds the packs; then reload and Continue
  sv = pg.evaluate("""ids => { const S = __SF; S.save(); const sv = JSON.parse(localStorage.getItem('shardfall.save.v1')); const rows = sv.eco.pop.mons;
    const row = id => rows.find(r => r[0] === id) || null; return { ok: ids.map(id => !!row(id)), bags: ids.map(id => { const r = row(id); return r && r.length > 12 ? r[12] : 'absent'; }), uid: sv.uid,
      maxBag: Math.max(0, ...ids.map(id => { const r = row(id); return r && Array.isArray(r[12]) ? Math.max(0, ...r[12].map(i => i.uid)) : 0; })) }; }""", [whole, part, peek, fresh])
  check(all(sv['ok']), 'all four creatures are in the save', sv)
  check(all(isinstance(x, list) for x in sv['bags'][:3]) and sv['bags'][0] == [], 'the snooped and robbed creatures\' packs are written to the save (the bare one as an empty pack)', sv['bags'][:3])
  check(sv['bags'][3] in ('absent', None), 'the untouched creature\'s unrolled loot is not written to the save', sv['bags'])
  check(sv['uid'] > sv['maxBag'], 'the save\'s next item uid is above every uid in the saved packs', sv)
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(500); pg.evaluate(HELP)
  pg.evaluate("ids => { __T.ids = ids; __SF.setRng(() => 0); }", [whole, part, peek, fresh])
  r = pg.evaluate("""ids => ids.map(id => { const m = __T.by(id); return m ? { has: true, pack: m.pack2 ? __T.rows(m.pack2.items) : null, purse: m.purse } : { has: false }; })""", [whole, part, peek, fresh])
  check(all(x['has'] for x in r), 'after reload and Continue the same four creatures (same actor ids) are back', r)
  check(r[0]['has'] and r[0]['pack'] == [] and not r[0]['purse'], 'whole theft: the robbed creature comes back with an empty pack, not a refilled one', r[0])
  check(r[1]['has'] and r[1]['pack'] == part_left, 'partial theft: the pack holds exactly what was left, same items and uids', [r[1], part_left])
  check(r[2]['has'] and r[2]['pack'] == peek_pack, 'snoop only: the same pack comes back unchanged', [r[2], peek_pack])
  check(r[3]['has'] and r[3]['pack'] is None, 'untouched: still no rolled pack (its loot is rolled when it is needed)', r[3])
  # the robbed creature dies: its body holds no loot it was robbed of. A kill still rolls rare loot (and maps for strong foes) on its own.
  k = pg.evaluate("""([a, bId, d]) => { const S = __SF, SF = S.SF, out = {}; S.setRng(() => .99);   // the fresh roll takes the top of each range; no rare drop
    const body = id => { const m = __T.by(id), MON = S.MON[m.type]; S.killMon(m, S.P); const c = S.ents.filter(e => e.kind === 'corpse' && e.mon === m.type && Math.hypot(e.x - m.x, e.y - m.y) < .1).pop();
      const rare = new Set((MON.rare || []).map(r => r[0])); return { loot: c.cont.items.filter(i => i.id in MON.loot && !(rare.has(i.id) && i.magic)).map(i => [i.uid, i.id, i.qty]).sort((x, y) => x[0] - y[0]), all: c.cont.items.map(i => i.id) }; };
    out.whole = body(a); out.part = body(bId); out.fresh = body(d); return out; }""", [whole, part, fresh])
  check(k['whole']['loot'] == [], 'the robbed creature\'s body holds none of its stolen loot after the reload', k['whole'])
  check(k['part']['loot'] == part_left, 'the partly robbed creature\'s body holds exactly the rest of its pack', [k['part'], part_left])
  check(len(k['fresh']['loot']) > 0, 'an untouched creature still drops freshly rolled loot', k['fresh'])
  rm = pg.evaluate("""xy => { const S = __SF, c = S.ents.find(e => e.kind === 'corpse' && !e.gone && e.mon && Math.hypot(e.x - xy[0], e.y - xy[1]) < .2); if (!c) return null;
    const L = new Set(Object.keys(S.MON[c.mon].loot)); return c.cont.items.filter(i => L.has(i.id) && !i.magic).map(i => [i.uid, i.id, i.qty]).sort((a, b) => a[0] - b[0]); }""", dies_xy)
  check(rm == d, 'death then save: after the reload that body still holds exactly the rest, nothing stolen came back', [rm, d])
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('\n' + ('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails)))
sys.exit(1 if fails else 0)
