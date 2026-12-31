# The first hour as a newcomer (played in one sitting, 2026-12-25) in the built game (Playwright + Chrome). Checks: quest arrows go where the
# work is (the moongate or ferry for travel, the forge for smelting, the deer for sinew) and not back to the giver; inside a dungeon the arrow
# leads to the work and not out again; the Winter Ledger warns a beginner and no lead points back at it; an open door waits for the
# shopkeeper beside you; water nobody chose does not come before a person; a Greenhand wakes whole, a veteran at a quarter.
# usage: python3 tests/world-smoke/first_hour.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 760}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J = lambda js, a=None: pg.evaluate(js, a)
  J("""() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; S.P.cx.quests = S.P.cx.quests || {};
    window.__at = (id, p, x, y) => { const P = S.P; P.x = x; P.y = y; P.cx.track = id; S.gqAll()[id] = { s: 'active', p, at: 1 }; for (let i = 0; i < 30; i++) S.update(.05); const o = S.questObjective(); return { t: o.t, n: o.at && o.at.name, x: o.at && o.at.x, y: o.at && o.at.y, kind: o.at && o.at.kind }; }; }""")

  r = J("() => __at('VY1', [0], 640.5, 1000.5)")
  check(r['n'] == 'Moongate' and abs(r['x'] - 654) < 1 and abs(r['y'] - 1008) < 1, 'travel by gate or boat: the arrow goes to the moongate by the East Gate, not back to the magister', r)
  r = J("() => __at('BN1', [0, 0, 0], 847.5, 852.5)")
  check(r['n'] == 'The ferry' and 860 < r['x'] < 892, 'cross on the ferry: the arrow goes to the ferry', r)
  r = J("() => __at('BN1', [1, 1, 0], 950.5, 905.5)")
  check(r['kind'] != 'npc' and 'Maeve' not in (r['n'] or ''), 'bring 4 sinew with none in the pack: the arrow goes to the deer', r)
  r = J("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('sinew', 4), 9999); return __at('BN1', [1, 1, 0], 950.5, 905.5); }")
  check('Maeve' in (r['n'] or ''), 'with the sinew in the pack it goes back to Maeve', r)
  r = J("() => { const g = __SF.workplace(['forge'], { id: 'MY1', npc: 'smith', town: 'mynoc', giver: 'Brega' }, 'Forge'); return g && [g.name, g.x, g.y]; }")
  check(r and r[0] == 'Forge', 'a forge is found for the smelting', r)

  # with the thief's letter in the pack and the skeleton's gate 60 m on, the arrow goes there before it goes home; not without other work in hand, after Stop tracking, or beside the giver
  WAY = """([other, off, home]) => { const S = __SF, P = S.P, q = S.gqAll(); for (const k in q) delete q[k]; P.greenhand = { s: 0, end: null }; P.cx.recHide = false; P.cx.abAud = { n: 1 }; S.LEAD.off = off; S.LEAD.way = {};
    const h = S.ents.find(e => e.kind === 'npc' && e.name.startsWith('Sergeant-at-arms Roderic Hale')), t = S.TUT_SPOT.letter(); P.x = home ? h.x : t.x; P.y = home ? h.y + 1.2 : t.y; P.pack.items = P.pack.items.filter(i => i.id !== 'royal_letter'); S.SF.addItem(P.pack, S.SF.newItem('royal_letter', 1), 9999);
    q.BW1 = { s: 'done', p: [1, 2] }; q.LT1 = { s: 'active', p: [1], at: 1 }; if (other) q.CG1 = { s: 'active', p: [], at: 2 }; P.cx.track = 'LT1'; const ready = S.gqReady('LT1'); S.leadOnWay(); const first = P.cx.track; P.cx.track = 'LT1'; S.leadOnWay(); const out = { ready, first, again: P.cx.track };
    P.pack.items = P.pack.items.filter(i => i.id !== 'royal_letter'); for (const k in q) delete q[k]; P.cx.track = null; S.LEAD.off = false; return out; }"""
  r = J(WAY, [True, False, False]); check(r == {'ready': True, 'first': 'CG1', 'again': 'LT1'}, 'work done and more in hand close by: the arrow goes there first, and says so once', r)
  for a, m in (([False, False, False], 'nothing else in hand'), ([True, True, False], 'after Stop tracking'), ([True, False, True], 'beside the giver')):
    r = J(WAY, a); check(r['ready'] and r['first'] == 'LT1', m + ': the arrow leads to the giver', r)

  d = J("""() => { const S = __SF, lv = (x, y) => S.levelAt(Math.floor(x), Math.floor(y)), site = S.STAIRS.find(s => !s.dg && !lv(s.x, s.y) && s.y > 600), out = __at('WL1', [1, 0], site.x + 8.5, site.y + .5);
    const one = __at('WL1', [1, 0], site.to.x, site.to.y), s1 = S.STAIRS.find(s => lv(s.x, s.y) === 1 && lv(s.to.x, s.to.y) === 2), two = __at('WL1', [1, 0], s1.to.x, s1.to.y);
    return { site: [site.x, site.y], out, one, s1: [s1.x, s1.y], two, lvl: lv(two.x + .5, two.y + .5) }; }""")
  check([d['out']['x'], d['out']['y']] == d['site'], 'outside the Sunken Bell the arrow marks the stair itself', d)
  check([d['one']['x'], d['one']['y']] == d['s1'], 'on its first floor the arrow goes to the stair down, not the way out', d)
  check(d['lvl'] == 2, 'on its second floor it goes to the sentinels there', d)

  r = J("""() => { const S = __SF, P = S.P, q = S.gqAll(); for (const k in q) delete q[k]; P.x = 426.5; P.y = 1066.5; P.cx.track = null; P.cx.recHide = false; P.cx.abAud = { n: 1 }; const gh0 = P.greenhand; P.greenhand = { s: 0, end: null }; P.skills.tactics.v = 300;
    q.WL1 = { s: 'active', p: [1, 0], at: 9 }; const hard = S.gqTooHard('WL1'); q.BK1 = { s: 'done' }; S.gqLead('BK1'); const low = P.cx.track; P.cx.track = null; P.skills.tactics.v = 450; const fit = !S.gqTooHard('WL1'); S.gqLead('BK1'); P.greenhand = gh0; return { hard, low, fit, high: P.cx.track }; }""")
  check(r['hard'] and r['low'] != 'WL1' and r['fit'] and r['high'] == 'WL1', 'a lead points back at the Winter Ledger only from Tactics 40', r)

  r = J("""() => { const S = __SF, P = S.P; let best = null; for (const n of S.ents) { if (n.kind !== 'npc' || n.gone) continue; for (const d of S.DOORS) { const m = d.axis === 'z' ? [d.x, d.y + .5] : [d.x + .5, d.y], k = Math.hypot(n.x - m[0], n.y - m[1]); if (k > 2.8 && k < 3.7 && (!best || k < best.k)) best = { n, d, k, m }; } }
    if (!best) return null; const { n, d, m, k } = best, t = 1.3 / k; if (!d.open) S.setDoor(d, true); d.cd = 0; P.x = m[0] + (n.x - m[0]) * t; P.y = m[1] + (n.y - m[1]) * t; P.sel = null; P.ghost = false; S.interact(); return { who: n.name, open: d.open, sel: P.sel && P.sel.name }; }""")   # 1.3 m inside the door, the keeper further off than the door
  check(r and r['open'] and r['sel'], 'an open door waits: Interact talks to the person in reach on your side of it', r)

  r = J("""() => { const S = __SF, P = S.P, max = S.SF.maxHp(P), go = () => { P.ghost = true; P.hp = 0; S.resurrect({ x: 426.5, y: 1067.5 }); return Math.round(100 * P.hp / max); }; const g = P.greenhand; P.greenhand = { s: 0, end: null }; const green = go(); P.greenhand = { s: 0, end: 'veteran' }; const vet = go(); P.greenhand = g; return { green, vet }; }""")
  check(r['green'] == 100 and 24 <= r['vet'] <= 27, 'a Greenhand wakes whole, a veteran at a quarter', r)

  # after the fourth quest (2026-12-26): never an empty errand line, never a drill for a weapon you do not use, a moongate for a far giver, and a choice
  NEXT = """([skills, done, town]) => { const S = __SF, P = S.P, q = S.gqAll(); for (const k in q) delete q[k]; for (const k in P.skills) P.skills[k].v = 0; for (const [k, v] of skills) P.skills[k].v = v * 10;
    P.greenhand = { s: 0, end: null }; P.ghost = false; P.hp = S.SF.maxHp(P); P.cx.recs = []; P.cx.recHide = false; P.cx.abAud = { n: 1 }; P.cx.track = null; S.LEAD.off = false; done.forEach((id, i) => { q[id] = { s: 'done', p: [], at: i }; });
    const last = done[done.length - 1], g = S.GQD[last], n = S.ents.find(e => e.kind === 'npc' && e.role === g.npc && e.town === g.town && (!g.giver || e.name.startsWith(g.giver))); P.x = n.x + 1; P.y = n.y; S.gqLead(last); const o = S.questObjective(), html = S.leadCard();
    return { next: P.cx.track, way: o && o.way && o.way.n, log: S.LOG.slice(-1)[0].t, choices: S.gqChoices(), rows: (html.match(/gqgo/g) || []).length, title: html.includes('Where next?') }; }"""
  FIGHT = [['swordsmanship', 50], ['tactics', 30], ['healing', 20]]
  r = J(NEXT, [FIGHT, ['RM1', 'BW1', 'CG1', 'FT1']])
  check(r['next'] == 'BN2' and len(r['choices']) == 3 and r['title'] and r['rows'] == 3 and '40 gold' in r['log'], 'a swordsman back from the footpads: the wolves next, and three ways to choose from', r)
  r = J(NEXT, [FIGHT, ['RM1', 'BW1', 'CG1', 'FT1', 'BN2']]); check(r['next'] and len(r['choices']) == 3, 'and after the wolves the errand line is not empty', r)
  r = J(NEXT, [[['archery', 50], ['tactics', 30], ['anatomy', 20]], ['RM1', 'WM1']]); check(r['next'] == 'FT1', 'an archer goes to the footpads with the bow, not to the sword drills', r)
  r = J(NEXT, [[['magery', 50], ['meditation', 20]], ['RM1', 'MG1', 'VY1']]); check(r['next'] == 'ML1' and r['way'] == 'Moongate to Moonglen' and 'moongate' in r['log'], 'a mage is sent to the college, and the arrow to the moongate, not over the sea', r)
  r = J(NEXT, [[['animaltaming', 50], ['animallore', 30]], ['RM1', 'TM1', 'ST1']]); check(r['next'] == 'TM2', 'a tamer is sent to win a horse, not to the bank', r)
  r = J(NEXT, [FIGHT, ['RM1', 'BW1']]); check(not r['title'], 'no choice before the third piece of work', r)
  r = J("""() => { const S = __SF, P = S.P, q = S.gqAll(), all = Object.keys(S.GQD); for (const k in P.skills) P.skills[k].v = 1000; for (const k in q) delete q[k]; const dry = []; let id = 'RM1', n = 0; while (id && n++ < 90) { q[id] = { s: 'done', p: [], at: n }; id = S.gqNextLead(id); } return { n, left: all.filter(k => S.GQD[k].town && !q[k]).length }; }""")
  check(r['n'] > 30, 'leads go on for more than thirty pieces of work', r)
  J(NEXT, [FIGHT, ['RM1', 'BW1', 'CG1', 'FT1']]); J("() => { const S = __SF; S.P.created.town = 'abeerdoom'; S.P.cx.track = null; S.openPanel('journal'); }"); check(pg.locator('#panel [data-a=gqgo]').count() >= 2, 'the journal offers the same choice while nothing is tracked')
  pg.locator('#panel [data-a=gqgo]').first.click(); r = J("() => [__SF.P.cx.track, document.querySelector('#panel').hidden, !!__SF.questObjective()]"); check(r[0] and r[1] and r[2], 'one press shuts the window and sets the arrow', r)
  J(NEXT, [FIGHT, ['RM1', 'BW1', 'CG1', 'FT1']]); J("() => { const S = __SF, P = S.P; S.LEAD.last = 'FT1'; P.talkTo = S.ents.find(e => e.kind === 'npc' && e.name.startsWith('Sergeant-at-arms Roderic Hale')); P.x = P.talkTo.x + 1; P.y = P.talkTo.y; S.openPanel('trainer'); }"); pg.locator('#panel [data-a=tab][data-t=work]').click()
  r = J("() => [...document.querySelectorAll('#panel .sec')].slice(0, 2).map(e => e.textContent)"); check(len(r) == 2 and 'Footpads' in r[0] and r[1] == 'Where next?', 'the work just handed in stands first at its giver, with the choice under it', r)
  # the bug hunt of 2026-12-26: what is in hand, trees from the middle of the city, a tooltip that stayed
  HELD = "([held, done]) => { const S = __SF, P = S.P, q = S.gqAll(); for (const k in q) delete q[k]; P.greenhand = { s: 0, end: null }; P.cx.abAud = { n: 1 }; P.cx.track = null; P.cx.recs = []; P.cx.recHide = false; P.ghost = false; S.LEAD.off = false; held.forEach(([id, p], i) => { q[id] = { s: 'active', p, at: 10 + i }; }); q[done] = { s: 'done', p: [], at: 1 }; S.gqLead(done); return [P.cx.track, S.LOG.slice(-1)[0].t]; }"
  r = J(HELD, [[['TJ1', [99, 99, 99, 99]], ['CF1', [0, 0]]], 'BK1']); check(r[0] == 'TJ1' and 'Ready to hand in' in r[1], 'work ready to hand in comes before newer work', r)
  r = J(HELD, [[['PT1', [0, 0, 0]]], 'BK1']); check(r[0] and r[0] != 'PT1', 'work that needs company is not what the arrow falls back on', r)
  r = J("() => { const S = __SF, P = S.P, at = (x, y) => { P.x = x; P.y = y; const g = S.grounds('lumberjacking', 'Trees'); return g && g.x; }; return [at(357.5, 953.5), at(427.5, 1068.5)]; }"); check(r[0] != 252 and r[1] == 252, 'a jump across the city: the nearest trees are looked for again at once', r)
  r = J("() => { __SF.P.pack.items = __SF.P.pack.items.filter(i => i.id !== 'log' && i.id !== 'pine'); return __at('CF1', [0, 0], 427.5, 1068.5); }"); check(r['kind'] != 'npc' and r['x'] == 252, 'from the middle of Abeerdoom the arrow finds the trees', r)
  r = J("() => { const P = __SF.P; P.hp = __SF.SF.maxHp(P); return __at('TM1', [0], 288.5, 1099.5); }"); check(r['kind'] != 'npc' and r['n'], 'the first taming points at hares or rats, not back at the stablemaster', r)
  r = J("() => { const S = __SF, P = S.P; const full = __at('BD1', [0], 426.5, 921.5); P.hp = 5; const hurt = __at('BD1', [0], 426.5, 921.5); P.hp = S.SF.maxHp(P); return { full, hurt }; }"); check(r['full']['kind'] != 'npc' and r['full']['n'] and not r['hurt']['n'], 'unhurt, the bandage lesson points at rats to fight; hurt, nowhere: bind it here', r)
  r = J("() => { const S = __SF, out = {}; for (const [to, x, y] of [['mynoc', 398.5, 1026.5], ['skara', 398.5, 1026.5], ['abeerdoom', 827.5, 852.5]]) { S.BDS.to = to; const o = __at('ES1', [1, 0], x, y); out[to] = o.n; } S.BDS.to = null; return out; }")
  check(r['mynoc'] == 'The bank in Mynoc' and 'ferry' in r['skara'] and 'ferry' in r['abeerdoom'], 'a traveller in your care: the arrow goes to the bank they asked for, by ferry over the strait', r)
  r = J("() => { const S = __SF, P = S.P, x = P.x, y = P.y, T = ['grave_knight', 'pale_wraith']; for (const e of S.ents) if (T.includes(e.type)) e.dead = true; P.x = 2447; P.y = 1349; const at = S.delve(T, 842.5, 1428.5); P.x = x; P.y = y; return at; }")
  check(r and r['x'] > 2460 and 'wraith' in r['name'], 'in a dungeon the arrow leaves a room with nothing in it for the next one', r)
  J("() => { const S = __SF; S.closePanel(); S.openPanel('bag'); }"); pg.wait_for_timeout(300); t = pg.locator('#panel [data-tip]:visible').first.bounding_box()
  pg.mouse.move(t['x'] + t['width'] / 2, t['y'] + t['height'] / 2); pg.wait_for_timeout(900); a = J("() => !document.querySelector('#itip').hidden"); J("() => __SF.closePanel()"); pg.wait_for_timeout(600)
  check(a and J("() => document.querySelector('#itip').hidden"), 'the tooltip goes when its window does', a)
  # a few things at a time (2026-12-30): Hale names a few pieces of work, one press shows the rest, nothing is locked, and work for two waits for company
  WORK = """([skill, held, press]) => { const S = __SF, P = S.P, q = S.gqAll(); for (const k in q) delete q[k]; q.RM1 = { s: 'done', p: [], at: 0 }; for (const k in P.skills) P.skills[k].v = 0; P.skills[skill].v = 500; P.skills.tactics.v = 300;
    P.greenhand = { s: 0, end: null }; P.cx.recs = []; P.cx.track = null; S.LEAD.last = null; held.forEach((id, i) => { q[id] = { s: 'active', p: [], at: i + 1 }; });
    const n = S.ents.find(e => e.kind === 'npc' && e.name.startsWith('Sergeant-at-arms Roderic Hale')); P.x = n.x + 1; P.y = n.y; P.talkTo = n;
    S.openPanel('trainer', 'work'); const b = document.querySelector('#panel [data-a=gqmoreall]'), more = b && b.textContent; if (press && b) b.click();
    const el = document.querySelector('#panel'), r = { offers: [...el.querySelectorAll('[data-a=gqacc]')].map(x => x.dataset.q), more, left: !!el.querySelector('[data-a=gqmoreall]'), secs: [...el.querySelectorAll('.sec')].map(x => x.textContent), text: el.innerText };
    S.closePanel(); return r; }"""
  r = J(WORK, ['swordsmanship', [], False]); check(len(r['offers']) == 3 and {'LT1', 'BW1'} <= set(r['offers']) and 'PT1' not in r['offers'] and 'more' in (r['more'] or ''), 'Hale names three pieces of work, a fighter\'s first, none of it for two', r)
  r = J(WORK, ['swordsmanship', [], True]); check({'LT1', 'BW1', 'WM1', 'LW1', 'FT1'} <= set(r['offers']) and not r['left'], 'one press shows all the rest, and every one can be taken', r)
  r = J(WORK, ['swordsmanship', ['LT1', 'BW1'], False]); check(len(r['offers']) == 1 and r['secs'][0].startswith(('The Stolen Letter', 'A Blade')), 'with two pieces in hand he names one more, under what is in hand', r)
  r = J(WORK, ['swordsmanship', ['LT1', 'BW1', 'WM1', 'LW1'], False]); check(len(r['offers']) == 1, 'however much is in hand, there is always something to take', r)
  r = J(WORK, ['magery', [], False]); check(r['offers'] and r['offers'][0] == 'LT1' and len(r['offers']) == 3, 'a mage hears of the letter first', r)
  r = J("() => { const S = __SF, P = S.P, at = (d, o) => S.companyNear({ remotes: new Map([[1, Object.assign({ kind: 'remote', x: P.x + d, y: P.y }, o)]]) }); return [S.companyNear(null), at(10), at(60), at(10, { ghost: true }), at(5, { kind: 'mon' }), S.companyNear({ remotes: new Map(), party: { members: [{ id: 'a' }] } })]; }")
  check(r == [False, True, False, False, False, True], 'company is a living player within 40 m, or your party wherever it is', r)
  # owner, 2026-12-31: every quest pays a mage reagents, and a Greenhand's kill of a weak creature that carries coin leaves a little more gold
  r = J("""() => { const S = __SF, P = S.P, SF = S.SF, was = P.skills.magery.v, n = id => SF.count(P.pack, id), out = [];
    for (const m of [500, 200]) { P.skills.magery.v = m; P.pack.items.length = 0; S.gqAll().BK1 = { s: 'active', p: [9, 9, 9, 9], at: 1 }; S.gqClaim('BK1'); out.push([S.gqAll().BK1.s, n('black_pearl'), n('nightshade'), S.LOG.map(l => l.t).filter(t => t.startsWith('Quest complete')).pop()]); }
    P.skills.magery.v = was; const kill = (type, gh) => { P.greenhand = gh ? { s: 0, end: null } : { s: 0, end: 'veteran' }; let g = 0; for (let i = 0; i < 120; i++) { const d = S.MON[type], m = S.addEnt({ kind: 'mon', type, name: d.n, x: P.x + 1, y: P.y, hp: 1, max: d.hp, state: 'idle', home: { x: P.x, y: P.y }, sect: 0, ward: 0, purse: 0 }); S.killMon(m, P); const c = S.ents.filter(e => e.kind === 'corpse').pop(); g += c.cont.items.filter(i => i.id === 'gold').reduce((s, i) => s + i.qty, 0); c.gone = true; } return g / 120; };
    const o = { quests: out, rat: kill('rat', true) - kill('rat', false), hare: kill('hare', true) - kill('hare', false) }; P.greenhand = { s: 0, end: null }; return o; }""")
  check(r['quests'][0][:3] == ['done', 10, 10] and '10 black pearls and 10 nightshade' in r['quests'][0][3] and r['quests'][1][:3] == ['done', 0, 0], 'a quest pays a mage ten pearls and ten nightshade, and nobody below Magery 30', r['quests'])
  check(7 < r['rat'] < 11 and r['hare'] == 0, 'a new player finds 6 to 12 more gold on a rat, and none on a hare', r)
  src = open(f, encoding='utf-8').read(); lets = [src[i:src.index(']', i)] for i in (src.index('const OW_UI = new Set('), src.index('const OW_COUNTER_ACTS = new Set('))]
  check(all(any("'%s'" % a in l for l in lets) for a in ('gqmoreall', 'gqgo', 'gqacc', 'gqclaim')), 'online lets every button of the Work page through')   # the press for the rest did nothing online at first
  check(not errs, 'no page errors', errs[:5]); b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
