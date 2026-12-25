# SBX-10 blood altars (src/altars.js, shared/altars.js; docs/design/BLOOD_ALTARS.md) in the built game (Playwright + Chrome): four altars'
# stones stand in the wild land beyond the starter grounds (props only: nothing blocks, no tile changes), each named on the world map;
# the four bosses are existing creatures scaled, painted through their sheet's mask and given the boss flag; stepping onto an altar
# wakes its rite, whose creatures come out of the ring stage by stage (no more alive than the stage allows), any kill counts, the boss
# rises after the fourth stage, falls with loot and cools the altar; walking away fails a rite and its creatures go; nothing of a rite
# is saved; the export for the server carries the altars' spawners and bosses; online the drawing follows the server's word
# (altOnNews); ?altars=off leaves the rites out.
# usage: python3 tests/world-smoke/altars.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
argv = sys.argv[1:]; shots = None
if '--shots' in argv: i = argv.index('--shots'); shots = argv[i + 1]; argv = argv[:i] + argv[i + 2:]
args = [a for a in argv if not a.startswith('--')]
f = os.path.abspath(args[0]); chrome = args[1] if len(args) > 1 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
# The altars stand in live wilds: wolf and orc packs roam near the Thornheart Altar and join the fight. The player must outlive them, or every
# later check fails for a dead player rather than for the altars. So the game's own loop is held (no unhealed time passes between two steps of
# the test) and every step goes through __step, which heals the player each .05 s. Healing once every 3 s was not enough: a pack killed the
# player in some CI runs, and healing a ghost leaves "ghost, hp 72". A death is still a failure, see "the player is still alive" below.
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
STEP = "window.__step = n => { const S = __SF, P = S.P; for (let t = 0; t < n; t++) { P.hp = S.SF.maxHp(P); S.update(.05); if (!P.ghost) P.hp = S.SF.maxHp(P); } };"
def boot(b, q='', vp=None):
  pg = b.new_page(viewport=vp or {'width': 844, 'height': 390}); errs = []
  pg.add_init_script(HOLD + STEP)
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f + q); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(500)
  return pg, errs
KILL_ROUND = """([id, n]) => { const S = __SF, P = S.P; for (let r = 0; r < n && S.altDev().st[id].ph === 'rite'; r++) { for (const e of S.ents.slice()) if (e.altar === id && !e.altarBoss && !e.dead && !e.gone) S.killMon(e, P); __step(20 * 3); } return S.altDev().st[id]; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg, errs = boot(b)
  # 1. the places and the bosses
  r = pg.evaluate("""() => { const S = __SF, A = S.ALR, gates = ['gate_east', 'gate_west', 'gate_north'].map(k => S.AB_PLAN.anchors[k]); const out = [];
    for (const s of A.SITES) { let props = 0; for (const [k, list] of S.PIECES) for (const q of list) if (q.alt === s.id) props++;
      out.push({ id: s.id, props, stand: S.canStand({ kind: 'player' }, s.x, s.y), gate: Math.round(Math.min(...gates.map(g => Math.hypot(g[0] - s.x, g[1] - s.y)))),
        code: S.RL.decode(S.RL.codeAt(S.RLG.grid, ...S.RL.cellOf(s.x, s.y))), label: S.ANN.labels.some(l => l.x === s.x && /Altar/.test(l.n)), prot: S.protAt(Math.floor(s.x), Math.floor(s.y)), lvl: !!S.levelAt(Math.floor(s.x), Math.floor(s.y)) }); }
    const bosses = Object.keys(A.BOSSES).map(id => { const d = S.MON[id], B = A.BOSSES[id], base = S.MON[B.base], m = S.BMOB[id];
      return { id, boss: d && d.boss, bigger: d && d.size > base.size && d.hp > 2 * base.hp, alias: S.BALIAS[id], tint: !!(m && m.variants && m.variants.some(v => v.primary === B.tint)), vari: d && d.bsVari, tame: d && d.tame } });
    const items = []; for (const id in A.BOSSES) { const m = A.BOSSES[id].mon; for (const k in m.loot) items.push(k); for (const [k] of m.rare) items.push(k); }
    return { out, bosses, missing: items.filter(k => !S.SF.ITEMS[k]), types: A.types().filter(t => !S.MON[t]) } }""")
  for o in r['out']:
    check(o['props'] >= 13 and o['stand'] and o['label'] and not o['prot'] and not o['lvl'], '%s: its stones (%d props) on open wild ground, named on the map' % (o['id'], o['props']), o)
    check(o['gate'] > 350 and o['code'] and not o['code']['starter'], '%s: %d m from Abeerdoom\'s gates, beyond the starter grounds (band %s, %s)' % (o['id'], o['gate'], o['code'] and o['code']['band'], o['code'] and o['code']['kind']), o)
  check(all(x['boss'] and x['bigger'] and x['alias'] and x['tint'] and x['vari'] == 1 and not x['tame'] for x in r['bosses']), 'four bosses: existing creatures scaled, painted through their sheet\'s mask, boss flag, never tamed', r['bosses'])
  check(not r['missing'] and not r['types'], 'every loot item and every creature an altar calls exists', r)
  # 2. the export: the altars' spawners and bosses for the server, the same as the shared rules
  ex = pg.evaluate("""() => { const pop = __ONLINE.worldSource().population ? __ONLINE.worldSource().population() : null; if (!pop) return null;
    const keys = pop.spawners.filter(s => s.key.startsWith('alt:')); return { n: keys.length, max0: keys.every(s => s.max === 0), bosses: Object.keys(__SF.ALR.BOSSES).every(id => pop.species[id] && pop.species[id].boss), all: __SF.ALR.types().every(t => keys.some(s => s.type === t)) } }""")
  check(ex is not None and ex['n'] == len(set(pg.evaluate('() => __SF.ALR.types()'))) and ex['max0'] and ex['bosses'] and ex['all'], 'the export carries an alt:<type> spawner for every creature and boss (max 0), the bosses with their flag', ex)
  # 3. a whole rite at the Thornheart Altar
  r = pg.evaluate("""() => { const S = __SF, A = S.ALR, s = A.SITES[0], P = S.P; S.WS.clock.setHour(S.GT, 13);
    P.x = s.x + 6; P.y = s.y + 6; __step(40); const idle = S.altDev().st.thorn.ph;
    P.x = s.x; P.y = s.y; const born = new Map();   // where each creature first stands, one tick after the altar calls it: they move after that
    for (let t = 0; t < 20 * 12; t++) { __step(1); for (const e of S.ents) if (e.altar === 'thorn' && !born.has(e)) born.set(e, Math.hypot(e.x - s.x, e.y - s.y)); }
    const st = S.altDev().st.thorn, near = S.ents.filter(e => e.altar === 'thorn' && !e.dead && !e.gone);
    return { idle, ph: st.ph, alive: near.length, types: [...new Set(near.map(e => e.type))], ring: Math.max(...born.values()), home: near.every(e => e.home.x === s.x && !e.sp), cap: s.stages[0][2] } }""")
  check(r['idle'] == 'idle' and r['ph'] == 'rite', 'an altar sleeps until someone steps onto its stones, then the rite wakes', r)
  check(0 < r['alive'] <= r['cap'] and r['types'] == ['timber_wolf'] and r['ring'] < 14 and r['home'], 'its first creatures (%d %s) come out of the ring, no more than the stage allows, bound to the altar, no spawner' % (r['alive'], ','.join(r['types'])), r)
  st = pg.evaluate(KILL_ROUND, ['thorn', 60])
  check(st['ph'] == 'boss', 'four stages of kills later the altar gathers itself for its champion', st)
  r = pg.evaluate("""() => { const S = __SF, P = S.P; __step(20 * 8); const b = S.ents.find(e => e.altar === 'thorn' && e.altarBoss && !e.dead);
    const log = [...document.querySelectorAll('#log div, .log div')].map(d => d.textContent).slice(-12);
    if (!b) return { b: null, log }; const at = { x: b.x, y: b.y, type: b.type }; S.killMon(b, P); __step(30);
    const body = S.ents.find(e => e.kind === 'corpse' && e.mon === at.type); return { b: at, st: S.altDev().st.thorn, body: body ? body.cont.items.map(i => i.id) : null, log } }""")
  check(r['b'] and r['b']['type'] == 'altar_thornback', 'Thornback rises on the altar after the fourth stage', r)
  check(r.get('body') and 'gold' in r['body'], 'it falls and leaves its remains with its loot: ' + ', '.join((r.get('body') or [])[:6]), r)
  check(r.get('st') and r['st']['ph'] == 'cool' and r['st']['until'] > 3000, 'its death cools the altar for an hour', r.get('st'))
  r = pg.evaluate("""() => { const S = __SF, s = S.ALR.SITES[0], P = S.P; P.x = s.x; P.y = s.y; __step(20 * 5); const ph = S.altDev().st.thorn.ph; const n = S.ents.filter(e => e.altar === 'thorn' && !e.dead && !e.gone).length; const v = S.altView('thorn'); return { ph, n, fires: v.ph } }""")
  check(r['ph'] == 'cool' and r['n'] == 0, 'a cold altar does not wake again', r)
  # healed every step above (__step), so a ghost here is a real fault, and every check below would fail for a dead player
  r = pg.evaluate("() => { const P = __SF.P; return { ghost: !!P.ghost, hp: P.hp } }")
  check(not r['ghost'] and r['hp'] > 0, 'the player is still alive after the boss fight (wild creatures roam near the altars)', r)
  # 4. a rite nobody holds fails; its creatures go
  r = pg.evaluate("""() => { const S = __SF, s = S.ALR.SITES[1], P = S.P; P.x = s.x; P.y = s.y; __step(20 * 10);
    const woke = S.altDev().st.cairn.ph, n = S.ents.filter(e => e.altar === 'cairn' && !e.dead && !e.gone).length;
    P.x = s.x + 80; P.y = s.y + 10; __step(20 * (S.ALR.CFG.leave + 3));
    return { woke, n, ph: S.altDev().st.cairn.ph, left: S.ents.filter(e => e.altar === 'cairn' && !e.dead && !e.gone).length, failed: S.altDev().stats.failed } }""")
  check(r['woke'] == 'rite' and r['n'] > 0 and r['ph'] == 'idle' and r['left'] == 0 and r['failed'] >= 1, 'walking away from a rite fails it after %d s; its creatures melt away' % 90, r)
  # 5. nothing of a rite is saved: a reload finds every altar idle, and no altar creature comes back
  r = pg.evaluate("""() => { const S = __SF, s = S.ALR.SITES[2], P = S.P; P.x = s.x; P.y = s.y; __step(20 * 10); const before = S.altDev().st.drowned.ph; S.save(); return before }""")
  pg.reload(); pg.wait_for_timeout(1200)
  pg.click('[data-c=cont]'); pg.wait_for_timeout(800)
  r2 = pg.evaluate("() => { const S = __SF; if (!S.P) return null; __step(20 * 2); return { st: Object.values(S.altDev().st).map(o => o.ph), altarEnts: S.ents.filter(e => e.altar).length } }")
  check(r == 'rite' and r2 is not None and (all(x in ('idle', 'rite') for x in r2['st']) and r2['altarEnts'] <= 3), 'a saved game holds no rite: after a reload the altars are idle (or newly woken by you standing there) with no old creature', {'before': r, 'after': r2})
  # 6. online the altar follows the server's word (combat { k: 'altar' })
  r = pg.evaluate("""() => { const S = __SF; S.altOnNews({ k: 'altar', id: 'barrow', ph: 'rite', stage: 2, kills: 3, need: 6, left: 0, msg: 'A third fire kindles on the altar.' });
    S.altOnNews({ k: 'altar', id: 'nowhere', ph: 'rite', stage: 9 }); return { net: S.ALT.net.barrow, bad: !!S.ALT.net.nowhere } }""")
  check(r['net'] and r['net']['stage'] == 2 and r['net']['kills'] == 3 and not r['bad'], 'the server\'s state notes are kept for the drawing; a bad one is dropped', r)
  # 7. tapping the slab tells its state
  r = pg.evaluate("""() => { const S = __SF, s = S.ALR.SITES[3], P = S.P; P.x = s.x + 1; P.y = s.y + 1; S.P.sel = null; const ok = S.altInteract(); return { ok } }""")
  check(r['ok'], 'the interact key beside a slab tells what the altar is', r)
  if shots:
    os.makedirs(shots, exist_ok=True)
    pg.evaluate("() => { const S = __SF, s = S.ALR.SITES[3], P = S.P; P.x = s.x + 3; P.y = s.y + 5; S.update(.05); window.__rafHold = false; requestAnimationFrame(window.__rafCb); }"); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(shots, 'altar.png'))
  check(not errs, 'no page errors', errs[:5])
  # 8. ?altars=off: the stones stay, no rite
  off, eo = boot(b, '?altars=off')
  r = off.evaluate("() => { const S = __SF, s = S.ALR.SITES[0], P = S.P; P.x = s.x; P.y = s.y; __step(20 * 8); return { n: S.ents.filter(e => e.altar).length, on: S.ALT.on } }")
  check(r['n'] == 0 and r['on'] is False and not eo, '?altars=off: the stones stay, no rite wakes', r)
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
