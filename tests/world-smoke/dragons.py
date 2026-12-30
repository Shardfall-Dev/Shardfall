# Dragons (src/dragons.js, shared/dragons.js; docs/design/DRAGONS.md) in the built game (Playwright + Chrome): switched off, the three
# breeds exist but no lair does and no Game Master list names them; with ?dragons=on the eleven lairs fill, each on open ground of the
# far wilds; a grown one circles over its lair while nobody is about and comes down before anyone is in reach; its breath shows a fixed
# cone for a second, strikes who stands in it and misses who steps out; a tame one fights with its softer numbers, breathes at its foe
# alone; a dead one gives its scales; online the drawing follows the server's word. The other creatures are taken away and the dice
# seeded, so that runs are alike. (A tame one's saves, stable, deed and trade: tests/server/unit/dragons.test.ts.)
# usage: python3 tests/world-smoke/dragons.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
argv = sys.argv[1:]; shots = None
if '--shots' in argv: i = argv.index('--shots'); shots = argv[i + 1]; argv = argv[:i] + argv[i + 2:]
f = os.path.abspath(argv[0]); chrome = argv[1] if len(argv) > 1 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); window.__free = () => { window.__rafHold = false; raf(window.__rafCb); }; }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
def boot(b, q=''):
  pg = b.new_page(viewport={'width': 1100, 'height': 700}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(HOLD)
  pg.goto('file://' + f + q); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300); return pg, errs
STEP = "window.__step = (s, each) => { const S = __SF; for (let i = 0; i < s * 20; i++) { if (!S.P.ghost) S.P.hp = S.SF.maxHp(S.P); S.update(.05); if (each && each()) return true; } return false; };"
def shot(pg, name):
  if shots: pg.evaluate("() => { __SF.render(); }"); pg.wait_for_timeout(200); pg.evaluate("() => { __SF.render(); }"); pg.screenshot(path=os.path.join(shots, name + '.png'))
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  # 1. off: the species, and nothing else
  pg, errs = boot(b)
  r = pg.evaluate("""() => { const S = __SF, D = S.DRR; return { on: S.DRG.on, mon: D.types().map(t => [t, !!S.MON[t], S.MON[t].dmg, D.BREEDS[t].mon.dmg]), lairs: S.SPAWNS.filter(s => s.drg || D.is(s.type)).length, alive: S.ents.filter(e => D.is(e.type)).length }; }""")
  check(not r['on'] and r['lairs'] == 0 and r['alive'] == 0, 'switched off: no lair, no dragon', r)
  check(all(m[1] and m[2] == m[3] for m in r['mon']), 'the three breeds exist with the shared table\'s blows, not doubled again', r['mon'])
  check(not errs, 'no page errors (off)', errs); pg.close()
  # 2. on: the lairs
  pg, errs = boot(b, '?dragons=on'); pg.evaluate(STEP)
  r = pg.evaluate("""() => { const S = __SF, D = S.DRR; return { lairs: S.SPAWNS.filter(s => s.drg).map(s => [s.type, s.n, S.canStand({ kind: 'mon' }, s.x, s.y), S.protAt(Math.floor(s.x), Math.floor(s.y))]), menu: __GM.catalog().filter(x => x.cat === 'mobs' && D.is(x.id)).length }; }""")
  check(len(r['lairs']) == 11 and all(l[1] == 1 and l[2] and not l[3] for l in r['lairs']), 'switched on: eleven lairs, each with its dragon on open wild ground', r)
  check(r['menu'] == 3, 'and the Game Master menu lists the three breeds', r['menu'])
  # 3. flight
  r = pg.evaluate("""() => { const S = __SF, P = S.P, D = S.DRR, o = {}, m = S.ents.find(e => e.type === 'cinder_dragon'); window.M = m; P.god = true; const put = d0 => { for (const d of [d0, d0 - 1, d0 - 2, d0 - 3]) for (let a = 0; a < 6.3; a += .2) { const x = m.x + Math.cos(a) * d, y = m.y + Math.sin(a) * d; if (S.canStand(P, x, y)) { P.x = x; P.y = y; return true; } } return false; };
    window.put = put; o.far = put(26); P.greenhand = null; let sd = 7; S.setRng(() => { sd = sd * 48271 % 2147483647; return sd / 2147483647; }); for (const q of S.SPAWNS) if (!q.drg) q.max = q.nightMax = 0; for (const e of S.ents) if (e.kind === 'mon' && !D.is(e.type)) e.gone = true; __step(400, () => { if (!m.aloft && Math.hypot(P.x - m.x, P.y - m.y) < 20) put(26); return m.aloft; });  o.up = !!m.aloft; __step(3); o.lift = S.drgLift(m); o.moved = Math.hypot(m.x - m.home.x, m.y - m.home.y); return o; }""")
  check(r['far'] and r['up'] and r['lift'] == 1, 'with nobody near for a while a grown dragon takes to the air', r); 
  pg.evaluate("() => { put(20); }"); shot(pg, 'aloft')
  r = pg.evaluate("""() => { const S = __SF, P = S.P, m = M, o = {}; put(14); S.update(.05); o.down = !m.aloft; o.lift0 = S.drgLift(m); o.st = m.state; __step(2.2); o.lift1 = S.drgLift(m); return o; }""")
  check(r['down'] and r['lift0'] > .9 and r['lift1'] == 0, 'it comes down when someone comes within 16 m, in two seconds', r)
  # 4. breath
  # a fight that starts by the creature's own decision (ecoThink, in the same tick) has the same clock: once in a while it used to breathe at once
  r = pg.evaluate("""() => { const S = __SF, P = S.P, m = M, out = []; for (let k = 0; k < 60 && out.length < 6; k++) { put(6); P.hp = S.SF.maxHp(P); m.state = 'idle'; m.target = null; m.nav = null; m.fightAt = undefined; m.r2At = 0; m.thinkAt = 0;
    for (let i = 0; i < 20 && m.state === 'idle'; i++) S.update(.05); if (m.state !== 'idle') out.push([m.state, m.mode]); } m.state = 'idle'; m.target = null; m.fightAt = undefined; m.r2At = 0; return out; }""")
  check(len(r) == 6 and not any(s == 'tele' and k == 'breath' for s, k in r), 'and it never opens a fight with it, whichever way the fight starts', r)
  r = pg.evaluate("""() => { const S = __SF, P = S.P, m = M, o = { first: null }; const full = () => { P.hp = S.SF.maxHp(P); }; for (let k = 0; k < 40 && !m.target; k++) { put(6); full(); __step(.5, () => m.state !== 'idle'); } o.met = !!m.target; const t0 = S.GT;
    // out of the cone, to the nearest ground beside or behind it that can be stood on: rock on one side, or both, must not leave the player standing in the fire
    const out = aim => { const a0 = Math.atan2(aim.y - m.y, aim.x - m.x); for (const d of [5, 4, 3, 6, 2, 7]) for (const t of [1.57, -1.57, 1.2, -1.2, 2, -2, 2.6, -2.6, 3.14]) { const x = m.x + Math.cos(a0 + t) * d, y = m.y + Math.sin(a0 + t) * d; if (S.canStand(P, x, y) && !S.DRR.inCone(m.x, m.y, aim.x - m.x, aim.y - m.y, x, y)) { P.x = x; P.y = y; return true; } } return false; };
    const alone = () => { for (const e of S.ents) if ((e.kind === 'mon' && !S.DRR.is(e.type)) || (e.kind === 'npc' && Math.hypot(e.x - m.x, e.y - m.y) < 40)) e.gone = true; if (m.target && m.target !== P) m.target = null; };   // whoever wandered in since would add blows of their own, or draw the dragon off: it breathes at a player only, and one that fought a troll or a pedlar never did again (2026-12-30)
    let hits = 0, miss = 0, first = null; o.cones = [];
    for (let i = 0; i < 20 * 120 && o.cones.length < 4; i++) { full(); if (i % 20 === 0) alone(); if (!(m.state === 'tele' && m.mode === 'breath')) { if (Math.hypot(P.x - m.x, P.y - m.y) > 6.5 || i % 100 === 0) put(5); S.update(.05); continue; }
      if (first === null) first = S.GT - t0; const step = o.cones.length % 2 === 1, aim = { ...m.aim }, st = S.GT; if (step && !out(aim)) { o.stuck = true; break; }
      if (o.cones.length === 0) window.shotNow = true; full(); let burnt = 0; for (let k = 0; k < 30 && m.mode === 'breath' && m.state !== 'rec'; k++) { alone(); const h = P.hp; S.update(.05); if (P.hp < h - 5) burnt += h - P.hp; } o.cones.push({ step, burnt, dur: S.GT - st, same: aim.x === m.aim.x && aim.y === m.aim.y }); }
    o.first = first; return o; }""")
  c = r['cones']; check(r['met'] and not r.get('stuck') and len(c) == 4 and all(k['same'] and .9 <= k['dur'] <= 1.35 for k in c), 'its breath is shown for a second in a cone that never moves', r)
  check(all((k['burnt'] == 0) if k['step'] else (10 <= k['burnt'] <= 44) for k in c), 'who stands in it burns, who steps out does not', c)   # 44 at most from the breath
  check(r['first'] is not None and r['first'] >= 2.9, 'never in the first seconds of a fight', r['first'])
  if shots:
    pg.evaluate("""() => { const S = __SF, m = M; for (let i = 0; i < 2000 && !(m.state === 'tele' && m.mode === 'breath'); i++) { S.P.hp = S.SF.maxHp(S.P); if (i % 100 === 0) put(5); S.update(.05); } for (let i = 0; i < 12; i++) S.update(.05); }"""); shot(pg, 'cone')
    pg.evaluate("() => { const S = __SF; for (let i = 0; i < 12; i++) { S.P.hp = 90; S.update(.05); } }"); shot(pg, 'breath')
  # 5. remains
  r = pg.evaluate("""() => { const S = __SF, m = M; S.killMon(m, S.P); const c = S.ents.find(e => e.mon === 'cinder_dragon' && e.cont); return { c: !!c, items: c && c.cont.items.map(i => [i.id, i.qty]), skin: S.MON.cinder_dragon.skin }; }""")
  check(r['c'] and any(i[0] == 'gold' and 400 <= i[1] <= 700 for i in r['items']) and r['skin']['dragonscale'] == [6, 9], 'a dead one leaves 400 to 700 gold, and scales for a knife', r)
  # 6. a tame one, and the save with the switch off
  r = pg.evaluate("""() => { const S = __SF, P = S.P, d = S.MON.rime_dragon, b = S.SF.SK.petBase(d); return { wild: [d.hp, d.dmg], tame: [b.hp, b.dmg, !!b.breath], slots: S.SF.SK.petSlots('rime_dragon'), min: S.SF.SK.TAME_MIN.rime_dragon }; }""")
  check(r['tame'][0] < r['wild'][0] / 1.8 and r['tame'][1][1] < r['wild'][1][1] and r['tame'][2] and r['slots'] == 5 and r['min'] == 96.3, 'a tame rime dragon is softer than a wild one, breathes, fills all five slots', r)
  # 7. what the server tells the online game
  r = pg.evaluate("""() => { const S = __SF, a = S.ents.find(e => e.type === 'rime_dragon'), o = {}; S.drgNews({ k: 'soar' }, a); o.up = !!a.aloft; S.drgNews({ k: 'land', dur: 2 }, a); o.down = !a.aloft; S.drgNews({ k: 'breath', a: 1, el: 'frost', x: a.x, y: a.y, tx: a.x + 4, ty: a.y }, a); S.drgNews({ k: 'breath', a: 9, el: 'fire', x: 1, y: 1, tx: 4, ty: 1 }, null); o.st = a.state; return o; }""")
  check(r == {'up': True, 'down': True, 'st': 'rec'}, 'online the drawing follows the server: up, down, breath, also from a dragon out of view', r)
  for _ in range(60):
    if pg.evaluate("() => { for (let i = 0; i < 6; i++) __SF.render(); return ['fire', 'frost'].map(k => __SF.VFX.pxHas('breath_' + k)).every(Boolean); }"): break
    pg.wait_for_timeout(50)
  r = pg.evaluate("""() => { const S = __SF, a = S.ents.find(e => e.type === 'rime_dragon'), n = S.VFX.pxCount; S.FX.length = 0; for (const el of ['fire', 'frost']) S.drgNews({ k: 'breath', a: 1, el, x: a.x, y: a.y, tx: a.x + 4, ty: a.y }, a); const f = S.FX.filter(q => q.k === 'breath'); return { painted: f.map(q => !!q.drawn), more: S.VFX.pxCount - n }; }""")
  check(r == {'painted': [True, True], 'more': 2}, 'fire and frost are drawn with the painted breath once it has decoded', r)
  check(not errs, 'no page errors (on)', errs)
  b.close()
print('dragons: ' + ('all passed' if not fails else str(fails) + ' FAILED')); sys.exit(1 if fails else 0)
