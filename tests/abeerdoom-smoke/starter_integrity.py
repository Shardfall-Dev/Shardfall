# What the starter lessons may not give away (Codex QA 2026-12-23), in the real game (Playwright + Chrome); run by run.py:
#   python3 tests/abeerdoom-smoke/starter_integrity.py Shardfall_v0.328.html [/path/to/chrome]
# Practice creatures (Hale's yard rats, the restless skeleton) leave an empty body under their own name that nobody can carve, wave
# after wave and through a save and reload, are never tamed, and never use up the first-loot hint; an ordinary rat still gives its
# loot, its hide and the hint. A Safe Place for Gold counts coins going into the bank and nothing else, and its words name the
# buttons the bank really shows.
import sys, os, json
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
WALK = open(os.path.join(here, '..', 'anniabreen-smoke', 'walker.js')).read()
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:900]))
  if not c: fails.append(msg)
def run(pg, body): return pg.evaluate('() => {' + WALK + body + '; return out; }')
HELP = """const goods = () => ['hide', 'meat', 'bone', 'gold'].map(id => SF.count(P.pack, id)), bodies = () => S.ents.filter(e => e.kind === 'corpse' && !e.gone && e.mon);
  const hint = () => document.querySelector('#log').textContent.includes('to loot');
  const carve = c => { P.x = c.x + .4; P.y = c.y; P.lootOpen = null; P.sel = c; S.ACT.skin(); const began = !!(P.task && P.task.kind === 'skin'); step(4); S.finishSkin(c); return began; };"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom' })"); pg.wait_for_timeout(1200)
  # 1. the yard: three waves, killed by you, by a guard and by a pet's or anyone's hand
  r = run(pg, HELP + """const h = npcNamed('Sergeant-at-arms Roderic Hale'); tp(h.x, h.y + 1.5); talkTo('Sergeant-at-arms Roderic Hale'); S.ACT.gqacc({ q: 'BW1' }); S.closePanel();
    if (!SF.count(P.pack, 'knife')) SF.addItem(P.pack, SF.newItem('knife', 1)); P.skills.animaltaming.v = 1000;
    const y = S.TUT_SPOT.yard(), rats = () => S.ents.filter(e => e.quest === 'yard' && !e.gone && e.hp > 0), guard = S.ents.find(e => e.kind === 'npc' && e.role === 'guard'); out.g0 = goods(); out.waves = []; out.names = []; out.began = []; out.items = []; out.tame = [];
    for (let wave = 0; wave < 3; wave++) { S.Q.guild.BW1.p = [1, 0]; S.TUT_PRACTICE.yard.next = 0; tp(y.x, y.y + 2.5); step(1.5); const rs = rats(); out.waves.push(rs.length);
      if (!wave && rs[0]) { P.x = rs[0].x + .8; P.y = rs[0].y; rs[0].target = null; rs[0].state = 'idle'; S.tameStart(rs[0]); out.tame = [!!(P.task && P.task.kind === 'tame'), document.querySelector('#log').textContent.includes('cannot be tamed')]; P.task = null; }
      rs.forEach((m, i) => S.damageMon(m, 999, 'phys', wave === 1 ? guard : i ? P : guard));
      for (const c of bodies().filter(c => c.mon === 'rat')) { out.names.push(c.name); out.items.push(c.cont.items.length); out.began.push(carve(c)); } }
    out.g1 = goods(); out.hint = hint(); out.hinted = !!P.lootHinted; const c = bodies().find(c => c.mon === 'rat'); P.lootOpen = c; P.x = c.x + .4; P.y = c.y; S.openPanel('loot'); out.btn = !!document.querySelector('#panel [data-a=skin]'); S.closePanel(); S.save();""")
  check(r['tame'] == [False, True], 'a practice rat cannot be tamed', r)
  check(r['waves'] == [2, 2, 2] and len(r['items']) >= 6 and not any(r['items']), 'three waves of yard rats, every body empty', r)
  check(set(r['names']) == {'barracks rat remains'}, 'the bodies are barracks rat remains, not dock rat remains', r)
  check(not any(r['began']) and r['g0'] == r['g1'] and not r['btn'], 'none of them can be carved, whoever killed it, and the window offers no Carve button', r)
  check(not r['hint'] and not r['hinted'], 'an empty practice body does not use up the first-loot hint', r)
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
  r = run(pg, HELP + """const cs = bodies().filter(c => c.mon === 'rat' && c.name === 'barracks rat remains'); out.n = cs.length; out.g0 = goods(); out.began = cs.map(carve); out.g1 = goods();""")
  check(r['n'] >= 1 and not any(r['began']) and r['g0'] == r['g1'], f"after a save and reload the {r['n']} saved bodies still give nothing", r)
  # 2. the cemetery drill's skeleton under its own name
  r = run(pg, HELP + """S.Q.guild.BW1 = { s: 'done', p: [1, 2] }; S.Q.guild.CG1 = { s: 'active', p: [], at: 0 }; const g = S.TUT_SPOT.grave(); S.TUT_PRACTICE.grave.next = 0; tp(g.x + 4, g.y); step(1); const sk = S.ents.find(e => e.quest === 'grave' && !e.gone); out.g0 = goods();
    S.damageMon(sk, 999, 'spell', P); const c = bodies().find(c => c.mon === 'skeleton' && Math.hypot(c.x - sk.x, c.y - sk.y) < .1); out.name = c && c.name; out.items = c && c.cont.items.length; out.began = carve(c); out.g1 = goods(); out.hinted = !!P.lootHinted; delete S.Q.guild.CG1; for (const e of S.ents.slice()) if (e.quest === 'grave') S.rmEnt(e);""")
  check(r['name'] == 'restless skeleton remains' and r['items'] == 0 and not r['began'] and r['g0'] == r['g1'] and not r['hinted'], 'the drill skeleton put down by a spell leaves restless skeleton remains, empty', r)
  r = run(pg, HELP + """S.Q.guild.CG1 = { s: 'active', p: [], at: 0 }; const g = S.TUT_SPOT.grave(), fell = () => { S.TUT_PRACTICE.grave.next = 0; tp(g.x + 4, g.y); step(1); const sk = S.ents.find(e => e.quest === 'grave' && !e.gone); if (!sk) return null; const old = new Set(bodies()); S.damageMon(sk, 999, 'phys', P, { w: S.SF.weaponOf(P.equip.weapon) }); const c = bodies().find(c => !old.has(c) && c.mon === 'skeleton'); return c && c.cont.items.map(i => [i.id, i.qty]); };
    out.first = fell(); out.p = S.gq('CG1').p[0]; out.again = fell(); delete S.Q.guild.CG1; for (const e of S.ents.slice()) if (e.quest === 'grave') S.rmEnt(e);""")
  check(r['first'] == [['gold', 15]] and r['p'] == 1 and r['again'] is None, 'put down by your own blade it has its purse on it, once: it does not rise again', r)
  # 3. an ordinary rat, as before: its own name, loot, the hint, one hide
  r = run(pg, HELP + """const m = S.addEnt({ kind: 'mon', type: 'rat', name: S.MON.rat.n, x: P.x + 1, y: P.y, hp: 5, max: 20, state: 'idle', home: { x: P.x, y: P.y }, sect: 0, ward: 0, purse: 0 }); S.damageMon(m, 999, 'phys', P);
    const c = bodies().find(c => c.name === S.MON.rat.n + ' remains'); out.items = c && c.cont.items.length; out.hint = hint(); const h0 = SF.count(P.pack, 'hide'); out.began = carve(c); out.hides = SF.count(P.pack, 'hide') - h0; out.again = carve(c); out.hides2 = SF.count(P.pack, 'hide') - h0;""")
  check(r['items'] >= 1 and r['hint'], 'an ordinary rat leaves its loot and the first-loot hint', r)
  check(r['began'] and r['hides'] == 1 and not r['again'] and r['hides2'] == 1, 'and one hide, once', r)
  # 4. the bank lesson, through the real buttons
  click = lambda sel: pg.click(sel, timeout=4000)
  r = run(pg, """const n = npcNamed('Aldous Penwright'); tp(n.x, n.y + 1.5); P.pack.items.length = 0; P.bank.items.length = 0; SF.addItem(P.pack, SF.newItem('gold', 100)); SF.addItem(P.pack, SF.newItem('tongs', 1)); talkTo('Aldous Penwright'); S.ACT.gqacc({ q: 'BK1' });
    out.gold = SF.count(P.pack, 'gold'); out.tongs = P.pack.items.find(i => i.id === 'tongs').uid; out.worn = SF.EQ.SLOT_IDS.find(s => P.equip[s]);""")
  st = lambda: pg.evaluate("() => { const S = __SF, q = S.gq('BK1'); return { s: q.s, p: [q.p[0] || 0, q.p[1] || 0], step: S.gqStep('BK1'), pack: S.SF.count(S.P.pack, 'gold'), bank: S.SF.count(S.P.bank, 'gold'), obj: S.questObjective().t }; }")
  check(r['gold'] == 120, 'twenty gold on Accept', r)
  click(f"#panel [data-a=dep][data-u=\"{r['tongs']}\"]"); a = st(); click(f"#panel [data-a=depeq][data-s={r['worn']}]"); c = st()
  check(a['p'][0] == 0 and c['p'][0] == 0, 'smith tongs and a worn piece put into the bank do not count as gold', [a, c])
  click(f"#panel [data-a=wd][data-u=\"{r['tongs']}\"]"); pg.evaluate("() => __SF.ACT.gqclaim({ q: 'BK1' })"); a = st()
  check(a['s'] == 'active' and a['pack'] == 120 and a['step'] == 0, 'the reported run (tongs in, tongs out) no longer claims the reward', a)
  r2 = run(pg, """SF.addItem(P.bank, SF.newItem('gold', SF.NOTE.MIN)); const w = SF.writeNote(P.bank, P.pack, SF.NOTE.MIN); out.ok = w.ok; const note = P.pack.items.find(i => i.id === 'bank_note'); S.ACT.dep({ u: note.uid }); out.p1 = S.gq('BK1').p[0] || 0; S.ACT.notecash({ u: note.uid }); out.p2 = S.gq('BK1').p[0] || 0;
    const gs = P.pack.items.filter(i => i.id === 'gold'); P.pack.items = P.pack.items.filter(i => i.id !== 'gold'); S.ACT.depgold(); out.p3 = S.gq('BK1').p[0] || 0; P.pack.items.push(...gs); P.bank.items = P.bank.items.filter(i => i.id !== 'gold'); S.renderPanel && S.renderPanel(); talkTo('Aldous Penwright');""")
  check(r2['ok'] and [r2['p1'], r2['p2'], r2['p3']] == [0, 0, 0], 'gold already in the bank, a bank note put in or cashed, and Deposit all gold with an empty purse do not count', r2)
  g = pg.evaluate("() => __SF.P.pack.items.find(i => i.id === 'gold').uid"); click(f'#panel [data-a=dep][data-u="{g}"]'); a = st()
  check(a['p'][0] == 1 and a['bank'] == 120 and a['pack'] == 0, 'one stack of gold put in with its own Deposit button counts', a)
  words = pg.evaluate("() => { __SF.gq('BK1').p = [1, 0]; return [document.querySelector('#panel').textContent, [...document.querySelectorAll('#panel [data-a=wd]')].map(b => b.textContent.trim())]; }")
  check('(press Take, Take all or Withdraw beside it)' in words[0] and {'Take', 'Take all', 'Withdraw'} >= set(words[1]) and 'Take all' in words[1], f"the lesson in the bank window names the buttons the bank shows ({', '.join(sorted(set(words[1])))})", words)
  pg.fill(f"#panel input[id^=bankq-]", '7'); click('#panel [data-a=wd][data-part]'); a = st()
  check(a['p'][1] == 1 and a['pack'] == 7 and a['bank'] == 113, 'Take moves part of the stack and counts', a)
  click('#panel [data-a=wd]:has-text("Take all")'); a = st(); check(a['pack'] == 120 and a['bank'] == 0, 'Take all moves the rest', a)
  pg.evaluate("() => { const S = __SF; S.ACT.gqclaim({ q: 'BK1' }); S.ACT.gqclaim({ q: 'BK1' }); S.ACT.gqpay({ q: 'BK1' }); }"); a = st()
  check(a['s'] == 'done' and a['pack'] == 130, 'claimed once: 10 gold, however often the button is pressed', a)
  pg.evaluate('() => __SF.save()'); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
  r = run(pg, "talkTo('Aldous Penwright'); S.ACT.gqacc({ q: 'BK1' }); S.ACT.gqclaim({ q: 'BK1' }); out.s = S.gq('BK1').s; out.g = SF.count(P.pack, 'gold');")
  check(r == {'s': 'done', 'g': 130}, 'after a reload it stays done and pays nothing more', r)
  # 5. Deposit all gold; and a save taken before this fix with the step already counted keeps it
  r = run(pg, "S.Q.guild.BK1 = { s: 'active', p: [], at: 0 }; talkTo('Aldous Penwright'); S.ACT.depgold(); out.p = S.gq('BK1').p[0]; out.bank = SF.count(P.bank, 'gold'); S.Q.guild.BK1 = { s: 'active', p: [1], at: 0 }; out.step = S.gqStep('BK1'); S.save();")
  check(r['p'] == 1 and r['bank'] == 130 and r['step'] == 1, 'Deposit all gold counts; an older save that already counted its deposit keeps it', r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('ALL PASS' if not fails else str(len(fails)) + ' FAILED'); sys.exit(1 if fails else 0)
