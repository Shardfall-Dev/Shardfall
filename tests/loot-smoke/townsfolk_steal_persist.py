# Townsfolk and NPC adventurers: what is stolen from them stays stolen (real game, Playwright + Chrome):
#   python3 tests/loot-smoke/townsfolk_steal_persist.py Shardfall_v0.120.html [/path/to/chrome]
# Townspeople are snooped and robbed through the Abilities window's Snooping button and the snoop panel's Steal buttons, the game
# saves the normal way, the page is reloaded and Continue is pressed. The same people (same actor ids) must come back with what is
# left in their packs: whole theft stays empty, partial theft keeps exactly the rest (same uids), snooping alone keeps the same pack,
# an untouched person still has no rolled pack. Stealing from an NPC adventurer takes from their real pack, and that is saved too.
# A robbed townsperson who dies leaves none of the pack on the body (shop stock stays off bodies, SF-QA-003); when they come back
# they carry a new pack (not a refill of the old one), and that survives a save and reload too.
# Setup only (no shortcut through the mechanic): the player is moved beside each person, given the skills, and the dice are fixed.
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
HELP = """() => { const S = __SF, P = S.P; window.__T = {
  step(sec) { for (let i = 0; i < Math.round(sec / .05); i++) { S.update(.05); P.hp = S.SF.maxHp(P); P.criminal = 0;
    for (const id of (__T.ids || [])) { const e = __T.by(id); if (e) { e.speed = 0; e.nav = null; e.x = e.__x ?? e.x; e.y = e.__y ?? e.y; } } } },
  by(id) { return S.ents.find(e => e.kind === 'npc' && e.actorId === id && !e.gone && !e.dead) || null; },
  rows(items) { return items.map(i => [i.uid, i.id, i.qty]).sort((a, b) => a[0] - b[0]); },
  pack(e) { const p = e.adv ? e.pack : e.pack2; return p ? __T.rows(p.items) : null; },
  beside(e) { e.__x = e.x; e.__y = e.y; P.x = e.x - 1; P.y = e.y; P.hidden = false; P.cdA = {}; P.task = null; }, }; }"""
SETUP = """() => { const S = __SF, P = S.P; P.hp = 999; for (const k of ['stealing', 'snooping']) P.skills[k].v = 1000;
  S.setRng(() => 0);   // every steal and snoop roll succeeds and nobody notices: the test is about what is saved, not the odds
  const ok = e => e && e.kind === 'npc' && !e.gone && !e.dead && e.actorId && e.role !== 'guard' && !e.dev && !e.online && !e.pack2 && e.life && !e.adv;
  const pool = S.LIFE.npcs.filter(ok), pick = []; for (const e of pool) if (pick.length < 5 && pick.every(o => Math.hypot(o.x - e.x, o.y - e.y) > 6)) pick.push(e);
  const adv = S.ADV.list.find(e => !e.gone && !e.dead && e.actorId && e.pack && e.pack.items.some(i => S.SF.ITEMS[i.id].trade && i.id !== 'gold'));
  __T.ids = pick.map(e => e.actorId).concat(adv ? [adv.actorId] : []); return { n: pool.length, ids: pick.map(e => e.actorId), names: pick.map(e => e.name), adv: adv ? adv.actorId : null }; }"""
SNOOP = """id => { const S = __SF, P = S.P, e = __T.by(id); if (!e) return { err: 'gone' }; __T.beside(e); P.sel = e; S.refreshHud(); S.openPanel('abilities'); const b = document.querySelector('#panel [data-a=abil][data-id=snoop]');
  if (!b) return { err: 'no Snoop button' }; b.click(); __T.step(.1); const btns = [...document.querySelectorAll('#panel [data-a=stealit]')].map(x => +x.dataset.u);
  return { pan: S.PANEL, btns, pack: __T.pack(e) }; }"""
STEAL = """([id, uid]) => { const S = __SF, P = S.P, e = __T.by(id); const b = document.querySelector('#panel [data-a=stealit][data-u="' + uid + '"]'); if (!b) return { err: 'no Steal button for ' + uid };
  P.cdA = {}; b.click(); const task = P.task && P.task.kind; __T.step(1.3); return { task, have: S.P.pack.items.some(i => i.uid === uid) || null, left: __T.pack(e) }; }"""
TRADE = "id => { const e = __T.by(id), p = e.adv ? e.pack : e.pack2; return p.items.filter(i => __SF.SF.ITEMS[i.id].trade).map(i => i.uid); }"

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 1280, 'height': 720}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(400)
  pg.evaluate(HELP); r = pg.evaluate(SETUP)
  check(len(r['ids']) == 5, f"five townspeople who carry a pack ({', '.join(r['names'])}; {r['n']} in town)", r)
  check(r['adv'], 'an NPC adventurer with something worth stealing', r)
  whole, part, peek, fresh, dies = r['ids']; adv = r['adv']
  # 1. whole theft: snoop, then steal until nothing tradeable is left
  s = pg.evaluate(SNOOP, whole)
  check(s.get('pan') == 'snoop' and s['btns'] and s['pack'], 'Snooping a townsperson opens their pack with Steal buttons', s)
  for _ in range(150):
    left = pg.evaluate(TRADE, whole)
    if not left: break
    pg.evaluate(SNOOP, whole); pg.evaluate(STEAL, [whole, left[0]])
  whole_left = pg.evaluate("id => __T.pack(__T.by(id))", whole)
  check(whole_left == [], 'whole theft through the Steal buttons empties the pack', whole_left)
  # 2. partial theft
  s = pg.evaluate(SNOOP, part); before = s['pack']; st = pg.evaluate(STEAL, [part, s['btns'][0]])
  check(st.get('task') == 'steal' and st['left'] is not None and sum(x[2] for x in st['left']) < sum(x[2] for x in before), 'one Steal takes from the townsperson\'s pack', [before, st])
  part_left = st['left']
  # 3. snoop only, 4. untouched
  peek_pack = pg.evaluate(SNOOP, peek)['pack']
  check(peek_pack, 'snooping alone rolls the pack it shows', peek_pack)
  check(not pg.evaluate("id => !!__T.by(id).pack2", fresh), 'an untouched townsperson has no rolled pack')
  # 5. the adventurer: the Steal buttons show their real pack, and a steal takes from it
  s = pg.evaluate(SNOOP, adv); a_before = s['pack']
  tgt = pg.evaluate("id => { const e = __T.by(id); const it = e.pack.items.find(i => __SF.SF.ITEMS[i.id].trade && i.id !== 'gold'); return it ? it.uid : null; }", adv)
  check(s.get('pan') == 'snoop' and tgt in s['btns'], 'Snooping an adventurer shows their own pack', [s, tgt])
  st = pg.evaluate(STEAL, [adv, tgt]); adv_left = st['left']
  check(st.get('task') == 'steal' and sum(x[2] for x in adv_left) < sum(x[2] for x in a_before), 'a steal takes from the adventurer\'s real pack', [a_before, st])
  # 6. robbed, then killed: the body holds exactly the rest of the pack; they come back with a new pack
  s = pg.evaluate(SNOOP, dies); st = pg.evaluate(STEAL, [dies, s['btns'][0]]); dies_left = st['left']
  d = pg.evaluate("""id => { const S = __SF, e = __T.by(id), purse = (e.life && e.life.gold) || 0; S.closePanel(); S.npcDies(e, null);
    const c = S.ents.find(o => o.kind === 'corpse' && o.npcBody === id && !o.gone); window.__dead = e;
    return { body: c ? c.cont.items.filter(i => !i.uid || !Object.values(e.equip || {}).some(q => q && q.uid === i.uid)).map(i => [i.uid, i.id, i.qty]) : null, gen: e.packGen, pack2: !!e.pack2 }; }""", dies)
  body_clean = d['body'] is not None and all(row not in d['body'] for row in dies_left)
  check(body_clean and d['gen'] == 1 and not d['pack2'], 'a robbed townsperson\'s pack is spent at death and none of it is on the body (shop stock stays off bodies)', [d, dies_left])
  # save the normal way, check the save, then reload and Continue
  pg.evaluate("() => __SF.closePanel && __SF.closePanel()")
  sv = pg.evaluate("""ids => { const S = __SF; S.save(); const sv = JSON.parse(localStorage.getItem('shardfall.save.v1')), np = sv.npcPacks || {};
    const a = (sv.adv.list || []).find(r => r.id === ids[5] || r.aid === ids[5] || r.actorId === ids[5]);
    return { rows: ids.slice(0, 5).map(id => np[id] || null), uid: sv.uid, adv: a ? a.pack.map(i => [i.uid, i.id, i.qty]).sort((x, y) => x[0] - y[0]) : 'none',
      maxBag: Math.max(0, ...Object.values(np).flatMap(r => (r.items || []).map(i => i.uid))) }; }""", [whole, part, peek, fresh, dies, adv])
  rows = sv['rows']
  check(rows[0] and rows[0].get('items') == [] and rows[1] and rows[2], 'the robbed and snooped townspeople\'s packs are written to the save (the emptied one as an empty pack)', rows)
  check(rows[3] is None, 'the untouched townsperson\'s unrolled pack is not written to the save', rows[3])
  check(rows[4] == {'gen': 1}, 'the dead townsperson\'s pack generation is saved (their old pack is on the body)', rows[4])
  check(sv['adv'] == adv_left, 'the adventurer\'s robbed pack is in the save as it is now', [sv['adv'], adv_left])
  check(sv['uid'] > sv['maxBag'], 'the save\'s next item uid is above every uid in the saved townsfolk packs', sv)
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(500); pg.evaluate(HELP)
  pg.evaluate("ids => { __T.ids = ids; __SF.setRng(() => 0); }", [whole, part, peek, fresh, adv])
  r = pg.evaluate("ids => ids.map(id => { const e = __T.by(id); return e ? { has: true, pack: __T.pack(e) } : { has: false }; })", [whole, part, peek, fresh, adv])
  check(all(x['has'] for x in r), 'after reload and Continue the same townspeople and adventurer (same actor ids) are back', r)
  check(r[0]['pack'] == [], 'whole theft: the robbed townsperson comes back with an empty pack, not a refilled one', r[0])
  check(r[1]['pack'] == part_left, 'partial theft: the pack holds exactly what was left, same items and uids', [r[1], part_left])
  check(r[2]['pack'] == peek_pack, 'snoop only: the same pack comes back unchanged', [r[2], peek_pack])
  check(r[3]['pack'] is None, 'untouched: still no rolled pack', r[3])
  check(r[4]['pack'] == adv_left, 'the robbed adventurer comes back with exactly the rest of their pack', [r[4], adv_left])
  # a steal after the reload still works on the saved pack (the Steal button acts on the restored items)
  if part_left:
    s = pg.evaluate(SNOOP, part); st = pg.evaluate(STEAL, [part, part_left[0][0]])
    check(st.get('task') == 'steal' and sum(x[2] for x in st['left']) == sum(x[2] for x in part_left) - 1, 'after the reload a Steal button takes from the restored pack', [st, part_left])
  # the dead townsperson comes back: a new pack (a different roll), which a reload keeps
  k = pg.evaluate("""id => { const S = __SF, e = S.LIFE.npcs.find(o => o.actorId === id); if (!e) return { err: 'not found' };
    const home = e.home || { x: e.x, y: e.y }; if (e.dead) S.npcdReturn(e, home); const pk = S.npcPack(e); return { dead: !!e.dead, gen: e.packGen, pack: __T.rows(pk.items) }; }""", dies)
  check(not k.get('dead') and k.get('gen') == 1 and k['pack'] and all(row not in k['pack'] for row in dies_left), 'the dead townsperson comes back with a new pack, not the robbed one', [k, dies_left])
  pg.evaluate("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(500); pg.evaluate(HELP)
  k2 = pg.evaluate("id => { const e = __SF.LIFE.npcs.find(o => o.actorId === id); return { gen: e.packGen, pack: e.pack2 ? __T.rows(e.pack2.items) : null }; }", dies)
  check(k2 == {'gen': 1, 'pack': k['pack']}, 'that new pack survives another save and reload', [k2, k['pack']])
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('\n' + ('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails)))
sys.exit(1 if fails else 0)
