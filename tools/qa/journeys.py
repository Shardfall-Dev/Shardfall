# Whole journeys, played for up to an hour each: melee, mage, archer, tamer, miner and smith, an explorer who follows no errand, and a
# returning player (owner's QA brief 2026-12-29). Built on first_adventure.py: every act is a key or a mouse click on what is on the screen;
# the page and the server are only READ (where things are, whether the two agree). The one thing set by hand is the returning player's past.
# usage: TEST_ADMIN_DATABASE_URL=… python3 tools/qa/journeys.py [melee mage archer tamer smith explorer returning mage2 tamer2] [--minutes 60] [--out DIR]
# writes DIR/<journey>.jsonl (every event, line and check), a screenshot a minute, and a summary at 5, 15, 30 and 60 minutes
import asyncio, json, math, os, re, sys, time
argv = sys.argv[1:]; opt = lambda n, d: argv[argv.index(n) + 1] if n in argv else d
MIN = float(opt('--minutes', 60)); OUT = opt('--out', '/tmp/journeys'); JS = [a for a in argv if a in ('melee', 'mage', 'archer', 'tamer', 'smith', 'explorer', 'returning', 'fallen', 'mage2', 'tamer2')] or ['melee', 'mage', 'archer', 'tamer', 'smith', 'explorer', 'returning']
sys.argv = ['x', '--online']; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path[:0] = [os.path.join(ROOT, 'tools', 'qa'), os.path.join(ROOT, 'tests', 'e2e')]
import first_adventure as FA
from playwright.async_api import async_playwright
EYE = """() => { const S = __SF, P = S.P, SF = S.SF, scr = e => { const q = S.pxOf(e.x, e.y); return [(q[0] - S.CAM.x) / S.CAM.f, (q[1] - S.CAM.y) / S.CAM.f]; }, d = e => Math.hypot(e.x - P.x, e.y - P.y), c = id => SF.count(P.pack, id), W = S.W;
  const o = S.questObjective(), w = o && (o.way || o.at), G = S.gqAll();
  return { x: P.x, y: P.y, hp: P.hp, max: SF.maxHp(P), mana: P.mana, ghost: !!P.ghost, ride: !!(P.mount || P.riding), armed: !!P.armed, armedOn: P.armed && (P.armT || P.sel || {}).nid || 0, task: P.task && P.task.label, bandaging: !!P.bandage, poison: !!P.poison, held: P.held && (P.held.id || 1), prep: !!P.prep, ranged: !!W.ranged || W.skill === 'archery', reach: W.reach || 1, wskill: W.skill,
    gold: c('gold'), band: c('bandage'), arrows: c('arrow'), pack: P.pack.items.map(i => [i.id, i.qty, i.uid, i.mat || null, i.starter ? 1 : 0]), eq: Object.fromEntries(Object.entries(P.equip).filter(e => e[1]).map(([k, v]) => [k, [v.id, v.dur === undefined ? null : v.dur, v.uid]])),
    skills: Object.fromEntries(Object.entries(P.skills).filter(e => e[1].v > 0).map(([k, v]) => [k, v.v])), stats: [P.str, P.dex, P.int],
    q: Object.fromEntries(Object.entries(G).map(([k, v]) => [k, [v.s, (v.p || []).join()]])), track: P.cx.track, line: o ? o.t : '', way: !!(o && o.way), to: w && w.x !== undefined ? { x: w.x, y: w.y, name: w.name || w.n || '' } : null, tip: ((document.querySelector('#obj small:not([hidden])') || {}).textContent) || '',
    panel: S.PANEL || S.SCREEN, talk: P.talkTo && P.talkTo.name, sel: P.sel && !P.sel.gone ? { nid: P.sel.nid, name: P.sel.name, kind: P.sel.kind, x: P.sel.x, y: P.sel.y, d: d(P.sel) } : null, hour: S.hourOfDay ? S.hourOfDay() : null, water: S.tAt(Math.floor(P.x), Math.floor(P.y)) === S.T.WA, stand: S.canStand(P, P.x, P.y), screen: S.SCREEN,
    mons: S.ents.filter(e => e.kind === 'mon' && !e.gone && !e.dead && !e.owner && !e.ownedBy && d(e) < 26).map(e => ({ nid: e.nid, type: e.type, name: e.name, x: e.x, y: e.y, hp: e.hp, mhp: e.max, d: d(e), los: S.los(P, e), quest: !!e.quest, scr: scr(e), diff: (S.MON[e.type] || {}).diff, calm: !!(S.MON[e.type] || {}).passive })).sort((a, b) => a.d - b.d).slice(0, 14),
    mine: S.ents.filter(e => e.kind === 'pet' && !e.gone && !e.dead && !e.foreign).map(e => ({ nid: e.nid, type: e.type, name: e.name, x: e.x, y: e.y, hp: e.hp, d: d(e), scr: scr(e) })),
    corps: S.ents.filter(e => e.kind === 'corpse' && !e.gone && d(e) < 14).map(e => ({ nid: e.nid, name: e.name, x: e.x, y: e.y, d: d(e), full: !!e.full, own: !!e.mine })).sort((a, b) => a.d - b.d).slice(0, 6),
    ow: S.ents.filter(e => e.kind === 'player' && !e.gone).length }; }"""
TAKE = "() => { const L = window.__qaLog || (window.__qaLog = { seen: new WeakSet() }), out = []; for (const l of __SF.LOG) if (!L.seen.has(l)) { L.seen.add(l); out.push(l.t); } return out; }"
SRV = """const a = [...W.actors.values()].find(a => a.info && a.info.name === name || a.ch && a.ch.name === name || a.name === name); if (!a) return null; const p = a.ch && a.ch.pack && a.ch.pack.items || [];
  return { x: a.s.x, y: a.s.y, hp: a.hp, mana: a.mana, ghost: !!a.ghost, armed: !!a.armed, gold: p.filter(i => i.id === 'gold').reduce((n, i) => n + i.qty, 0), n: p.length, stacks: p.map(i => i.id + ':' + i.qty).sort().join(), pets: (a.pets || []).length, stand: COL.canStand(T.world, a.s.x, a.s.y), bads: 0 };"""
class Gone(Exception): pass
class J(FA.Bot):
  def __init__(s, page, trade, kind, realm): super().__init__(page, trade, 'keys', kind, (1100, 700)); s.kind, s.r, s.f, s.first, s.lines, s.slain, s.mism, s.noloot, s.shotn = kind, realm, open(f'{OUT}/{kind}.jsonl', 'w'), {}, [], {}, [], set(), 0
  def ev(s, k, **o): t = round(time.time() - s.t0, 1); s.f.write(json.dumps({'t': t, 'k': k, **o}, ensure_ascii=False) + '\n'); s.f.flush()
  def say(s, *a): m = ' '.join(str(x) for x in a); s.ev('say', m=m[:600]); print(f'[{s.kind} {time.time() - s.t0:5.0f}s] {m[:400]}', flush=True)
  def mark(s, k, **o):
    if k not in s.first: s.first[k] = round(time.time() - s.t0); s.ev('first', what=k, **o); s.say('FIRST', k, o or '')
  def left(s): return MIN * 60 - (time.time() - s.t0)
  async def eye(s):
    for i in range(4):
      try: v = await s.p.evaluate(EYE); break
      except Exception as e: err = e; await asyncio.sleep(1)
    else: raise err
    if s.left() < 0: raise Gone('time is up')
    v['foe'] = next((m for m in v['mons'] if m['quest'] or re.search('market rat|big grey rat|letter thief', m['name'] or '', re.I)), None); return v   # as Bot.see
  async def walk(s, dx, dy):   # as Bot.walk with the run key held
    r, d = dx - dy, dx + dy; n = math.hypot(r, d); want = set()
    if n:
      want.add('Shift')
      if abs(r) / n > .38: want.add('d' if r > 0 else 'a')
      if abs(d) / n > .38: want.add('s' if d > 0 else 'w')
    for k in s.down - want: await s.p.keyboard.up(k)
    for k in want - s.down: await s.p.keyboard.down(k)
    s.down = want
  # ---- the watcher beside the player: every line of the log, page against server, a picture a minute, checkpoints ----
  async def watch(s, name):
    n, marks = 0, [5, 15, 30, 60, 90, 120]; last = None
    while True:
      await asyncio.sleep(3); n += 1
      try:
        for l in await s.p.evaluate(TAKE):
          s.ev('log', m=l); s.lines.append(l)
          if re.search(r'slain|You have killed|put down', l, re.I): s.slain[l] = s.slain.get(l, 0) + 1; s.mark('kill', line=l)
          if re.search(r'^You (take|loot)|Taken', l): s.mark('loot', line=l)
          if re.search(r'^(You buy|Bought)|for \d+ gold', l): s.mark('purchase or sale', line=l)
          if re.search(r'^Quest complete', l): s.say(l)
          if re.search(r'You have died|You are dead|You died', l): s.say('DEATH:', l)
        if n % 5 == 0:
          v = await s.p.evaluate(EYE); o = await asyncio.to_thread(s.r.do, SRV, name=name); st = ','.join(sorted(f'{i[0]}:{i[1]}' for i in v['pack']))
          s.ev('state', page={k: v[k] for k in ('x', 'y', 'hp', 'max', 'mana', 'ghost', 'gold', 'line', 'skills', 'stats', 'eq', 'panel', 'hour', 'water', 'stand')}, pack=st, srv=o)
          if o:
            bad = [k for k, b in (('hp', abs(o['hp'] - v['hp']) > 1.5), ('pos', math.hypot(o['x'] - v['x'], o['y'] - v['y']) > 3), ('ghost', o['ghost'] != v['ghost']), ('gold', o['gold'] != v['gold']), ('pack', o['stacks'] != st), ('armed', o['armed'] != v['armed'])) if b]
            both = [k for k in bad if last and k in last]
            if both: s.mism.append((round(time.time() - s.t0), both)); s.ev('MISMATCH', what=both, page=[v['x'], v['y'], v['hp'], v['gold'], st], srv=o)
            last = bad
        if n % 20 == 0: await s.pic('m%02d' % (n // 20))
        if marks and time.time() - s.t0 > marks[0] * 60: s.check(marks.pop(0), await s.p.evaluate(EYE))
      except Exception as e: s.ev('watch', e=str(e)[:200])
  def check(s, m, v): s.ev('CHECK', min=m, gold=v['gold'], skills=v['skills'], stats=v['stats'], eq=v['eq'], done=[k for k, q in v['q'].items() if q[0] == 'done'], kills=sum(s.slain.values()), deaths=s.deaths, first=s.first, mism=len(s.mism)); print(f'[{s.kind}] ==== {m} min: gold {v["gold"]}, kills {sum(s.slain.values())}, deaths {s.deaths}, done {[k for k, q in v["q"].items() if q[0] == "done"]}, skills {v["skills"]}, wears {[e[0] for e in v["eq"].values()]}, page/server differences {len(s.mism)}', flush=True)
  async def pic(s, n): await s.p.screenshot(path=f'{OUT}/{s.kind}-{n}.png', timeout=20000)
  # ---- hands ----
  async def go(s, x, y, stop, secs=240, until=None):   # walk there round the walls; a shut door is opened with E, or by clicking the door itself when E does something else
    t, path, at, stuck, lastp, last, tries = time.time(), [], 0, 0, None, 1e9, 0; ends = 0
    while time.time() - t < secs:
      v = await s.eye()
      if v['ghost']: await s.walk(0, 0); return 'ghost'
      if until and until(v): await s.walk(0, 0); return 'until'
      if math.hypot(v['x'] - x, v['y'] - y) <= stop: await s.walk(0, 0); return 'there'
      if [m for m in v['mons'] if m['d'] < 5 and not m['calm'] and not m['quest']] and v['hp'] < v['max'] * .5 and v['band'] and not v['bandaging']: await s.key('f', .2)
      if v['panel']: await s.shut()
      if not path or time.time() - at > 25 or stuck > 8:
        await s.walk(0, 0); r = await s.p.evaluate(FA.WAY, [x, y, max(.4, stop - .3)]); path, at = r['path'] if len(r['path']) > 1 else [], time.time()
        if stuck > 8: tries += 1; s.ev('stuck', at=[round(v['x'], 1), round(v['y'], 1)], to=[x, y], n=tries)
        stuck = 0
        if tries > 6: s.say('STUCK on the way to', round(x), round(y), 'at', round(v['x'], 1), round(v['y'], 1)); await s.pic('stuck%d' % s.shotn); s.shotn += 1; return 'late'
        if not path: s.say('no way on to', round(x), round(y), 'left', round(r['left'], 1), 'from', round(v['x'], 1), round(v['y'], 1)); return 'blocked'
      near = [i for i, q in enumerate(path[:8]) if math.hypot(q[0] - v['x'], q[1] - v['y']) < (1.3 if v.get('ride') and i < len(path) - 1 else .45)]   # in the saddle a step carries past a point: go on from the farthest one reached, never back
      if near: path = path[near[-1] + 1:]
      if not path:   # the way ends short of the place: the shore, a wall
        ends += 1
        if ends > 4: await s.walk(0, 0); s.say('the way ends', round(math.hypot(v['x'] - x, v['y'] - y)), 'm short of', round(x), round(y)); return 'blocked'
        continue
      stuck = stuck + 1 if lastp and math.hypot(lastp[0] - v['x'], lastp[1] - v['y']) < .02 else 0; lastp = (v['x'], v['y'])
      n = path[min(len(path) - 1, 1)]; await s.walk(n[0] - v['x'], n[1] - v['y']); await asyncio.sleep(.06)
      if stuck in (3, 7) and await s.p.evaluate(FA.SHUT):
        await s.key('e', .7); u = await s.eye()
        if u['panel'] or await s.p.evaluate(FA.SHUT):
          d = await s.p.evaluate("() => { const S = __SF, P = S.P, d = S.DOORS.filter(d => !d.open).sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0], q = S.pxOf((d.col[0] + d.col[2]) / 2, (d.col[1] + d.col[3]) / 2); return { x: d.x, y: d.y, scr: [(q[0] - S.CAM.x) / S.CAM.f, (q[1] - S.CAM.y) / S.CAM.f] }; }")
          s.ev('DOOR', e_gave=u['panel'], talk=u['talk'], sel=u['sel'], door=d, me=[u['x'], u['y']], last=s.lines[-2:]); await s.shut(); await s.p.mouse.click(d['scr'][0], d['scr'][1] - 24); await asyncio.sleep(.7); s.ev('door click', open=not await s.p.evaluate(FA.SHUT), panel=(await s.eye())['panel'])
          if await s.p.evaluate(FA.SHUT): await s.shut(); await s.key('Escape', .4); w = await s.eye(); await s.key('e', .8); s.ev('door after Esc', sel=w['sel'], open=not await s.p.evaluate(FA.SHUT), panel=(await s.eye())['panel']); await s.shut()
    await s.walk(0, 0); return 'late'
  async def see(s): return await super().see() if s.left() > 0 else (_ for _ in ()).throw(Gone('time is up'))
  async def key(s, k, w=.35): await s.walk(0, 0); await s.p.keyboard.press(k); await asyncio.sleep(w)
  async def shut(s):
    for _ in range(4):
      if not (await s.eye())['panel']: return
      await s.key('Escape', .25)
  async def ck(s, sel, w=.7):
    if not await s.p.locator(sel).count(): return False
    r = await s.click(sel); await asyncio.sleep(w); return r
  async def shift(s, k): await s.walk(0, 0); await s.p.keyboard.press(k); await asyncio.sleep(.3)
  async def heal(s, v, calm=False):   # as a player does: a bandage when hurt, standing still when no foe is near
    if s.kind == 'fallen' and not s.deaths or v['bandaging'] or v['ghost'] or v['hp'] > v['max'] * (.85 if calm else .6): return False
    if getattr(s, 'mend', None) and calm and v['mana'] > 12:   # a mage mends with the spell it has: once to prepare, once more to lay it on
      await s.walk(0, 0); await s.p.keyboard.press(s.mend); await asyncio.sleep(2.6)
      if (await s.eye())['held']: await s.p.keyboard.press(s.mend); await asyncio.sleep(1); s.mark('mended by a spell'); return True
      v = await s.eye()
    if not v['band']: return False
    await s.key('f', .3); s.mark('bandage'); return True
  async def rest(s, to=.9, secs=60):
    t = time.time()
    while time.time() - t < secs:
      v = await s.eye()
      if v['ghost'] or v['hp'] >= v['max'] * to or [m for m in v['mons'] if m['d'] < 6 and not m['calm']]: return
      await s.heal(v, True); await asyncio.sleep(1)
      if not v['band'] and any(i[0] == 'cookedmeat' for i in v['pack']): break
  # ---- a fight with any creature: click it, Space, walk up or stand off, bandage, loot ----
  async def pick(s, m):
    v = await s.eye(); f = next((x for x in v['mons'] if x['nid'] == m['nid']), None)
    if not f: return False
    for dy in (14, 26, 6):
      if 60 < f['scr'][0] < 1040 and 90 < f['scr'][1] < 610 and not (f['scr'][0] > 840 and f['scr'][1] < 260): await s.p.mouse.click(f['scr'][0], f['scr'][1] - dy); await asyncio.sleep(.2)
      v = await s.eye()
      if v['sel'] and v['sel']['nid'] == m['nid']: return True
      f = next((x for x in v['mons'] if x['nid'] == m['nid']), f)
    for _ in range(4):
      await s.key('q', .2); v = await s.eye()
      if v['sel'] and v['sel']['nid'] == m['nid']: return True
    return bool(v['sel'] and v['sel']['kind'] == 'mon')
  async def fight1(s, m, secs=90, spell=None):
    t, sel, hp0, hits = time.time(), False, m['hp'], 0
    while time.time() - t < secs:
      v = await s.eye()
      if v['ghost']: await s.walk(0, 0); s.say('killed while fighting', m['name'], 'others', [(x['name'], round(x['d'])) for x in v['mons'][:4]]); await s.dead(); return 'died'
      f = next((x for x in v['mons'] if x['nid'] == m['nid']), None)
      if not f: await s.walk(0, 0); return 'gone' if m['hp'] == hp0 and time.time() - t < 1.5 else 'won'
      if f['d'] > 24: await s.walk(0, 0); return 'far'
      if v['hp'] < v['max'] * .3 and (not v['band'] or v['bandaging']):
        n = f['d'] or 1; await s.walk((v['x'] - f['x']) / n, (v['y'] - f['y']) / n); await asyncio.sleep(1.2); continue
      if await s.heal(v): continue
      if v['panel']: await s.shut()
      if not (v['sel'] and v['sel']['nid'] == m['nid']):
        if f['d'] > 11 or not f['los']: await s.near(f, 8 if f['los'] else 1.5, 6); continue
        await s.walk(0, 0)
        if not await s.pick(f) and time.time() - t > 15: return 'cannot pick'
        continue
      if spell and v['mana'] > 5 and not v['bandaging']:
        if f['d'] > 9 or not f['los']: await s.near(f, 7 if f['los'] else 1.5, 5); continue
        await s.walk(0, 0)
        if not v['prep']: await s.p.keyboard.press(spell)
        await asyncio.sleep(.35); continue
      if not v['armed'] or v['armedOn'] and v['armedOn'] != m['nid']: await s.key(' ', .45); continue   # Attack; pressed with another chosen, it goes over to that one
      if v['ranged']:
        if not v['arrows']: s.say('out of arrows'); return 'no arrows'
        if f['d'] > 8 or not f['los']: await s.near(f, 6 if f['los'] else 1.5, 4)
        else: await s.walk(0, 0); await asyncio.sleep(.25)
        continue
      if f['d'] > v['reach'] - .1:
        if f['los']: await s.walk(f['x'] - v['x'], f['y'] - v['y']); await asyncio.sleep(.07)
        else: await s.near(f, 1.2, 4)
      else: await s.walk(0, 0); await asyncio.sleep(.12)
    await s.walk(0, 0); return 'late'
  async def near(s, f, stop, secs): return await s.go(f['x'], f['y'], stop, secs)
  async def loot(s):
    for _ in range(3):
      v = await s.eye(); c = next((c for c in v['corps'] if c['full'] and c['nid'] not in s.noloot and c['d'] < 10), None)
      if not c or v['ghost'] or [m for m in v['mons'] if m['d'] < 4 and not m['calm']]: return
      s.noloot.add(c['nid']); await s.go(c['x'], c['y'], 1.3, 12); before = {i[2]: i[1] for i in v['pack']}; await s.key('e', .9)
      v = await s.eye()
      if await s.ck('#panel [data-a=takeall]', 1): v2 = await s.eye(); s.mark('loot'); s.ev('loot', of=c['name'], got=[i[:2] for i in v2['pack'] if before.get(i[2]) != i[1]])
      else: s.ev('noloot', of=c['name'], panel=v['panel'], last=s.lines[-2:])
      await s.shut()
  async def hunt(s, want, done, secs, spell=None, roam=None):   # want(m): this creature; done(v): enough
    t, miss = time.time(), 0
    while time.time() - t < secs:
      v = await s.eye()
      if done(v): return True
      if v['ghost']: await s.dead(); continue
      near = [m for m in v['mons'] if want(m) or (m['d'] < 5 and not m['calm'] and (m['diff'] or 0) < 60)]
      if near:
        r = await s.fight1(near[0], 90, spell); s.ev('fight', who=near[0]['name'], type=near[0]['type'], r=r, hp=round((await s.eye())['hp']))
        if r == 'no arrows': return False
        if r == 'died': return False
        if r in ('late', 'cannot pick', 'far'): miss += 1
        if miss > 6: return False
        await s.loot(); await s.rest(.7, 40)
        if spell and (await s.eye())['mana'] < 12: await asyncio.sleep(12)
        continue
      to = roam(v) if roam else (v['to'] and (v['to']['x'], v['to']['y'], v['to']['name']))
      if not to: await asyncio.sleep(1); miss += .2; continue
      r = await s.go(to[0], to[1], 2.5, 60, lambda q: False)
      if r in ('blocked', 'late'): miss += 1
      if r == 'there': await asyncio.sleep(1.5); miss += .5
      if miss > 6: s.say('gives the hunt up at', round(v['x']), round(v['y']), 'line', v['line']); return False
    return done(await s.eye())
  # ---- dead: what a player does. The arrow leads a ghost to a healer or shrine; E; then back to the body ----
  async def dead(s):
    v = await s.eye(); s.deaths += 1; body = (v['x'], v['y']); s.mark('death'); s.say('dead at', round(v['x']), round(v['y']), 'line:', v['line'], '| tip:', v['tip'], '| arrow', v['to']); await s.pic(f'death{s.deaths}'); t = time.time()
    while time.time() - t < 420:
      v = await s.eye()
      if not v['ghost']: break
      if v['y'] < 200 and v['x'] < 200 and time.time() - t > 20 and await s.ck('[data-a=ghostret]', 2): s.say('back to the shrine by the ghost panel’s button'); continue   # below ground: the way out is the panel's button
      if not v['tip'].startswith('Press'):   # the golden arrow leads a ghost to the nearest healer or shrine
        r = await s.p.evaluate("() => { const S = __SF, P = S.P, L = [...(S.HEALERS || []), ...(S.SHRINES || []), ...S.ents.filter(e => e.kind === 'npc' && e.role === 'healer')]; return L.map(e => [e.x, e.y]).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y))[0]; }")
        if r: await s.ghostgo({'x': r[0], 'y': r[1]}, 60)
      await s.key('e', 1.2)
    v = await s.eye(); s.say('restored' if not v['ghost'] else 'STILL A GHOST', f'after {time.time() - t:.0f}s', 'hp', v['hp'], 'of', v['max'], '| line:', v['line'], '| tip:', v['tip'])
    if v['ghost']: return
    await s.rest(.8, 45); r = await s.go(body[0], body[1], 1.5, 240, lambda q: False); v = await s.eye(); s.say('back at the body:', r, 'bodies', [(c['name'], round(c['d'], 1), c['full']) for c in v['corps'][:3]], 'pack', len(v['pack']))
    if r == 'there': await s.key('e', 1); await s.ck('#panel [data-a=takeall]', 1); await s.shut(); s.say('pack after the body:', [i[:2] for i in (await s.eye())['pack']])
  async def ghostgo(s, to, secs):
    t = time.time()
    while time.time() - t < secs:
      v = await s.eye()
      if not v['ghost'] or math.hypot(v['x'] - to['x'], v['y'] - to['y']) < 1.8: break
      path = (await s.p.evaluate(FA.WAY, [to['x'], to['y'], 1.4]))['path']
      if len(path) < 2: s.say('ghost: no way on'); break
      for n in path[1:60:2]:
        for _ in range(12):
          v = await s.eye()
          if math.hypot(n[0] - v['x'], n[1] - v['y']) < .6: break
          await s.walk(n[0] - v['x'], n[1] - v['y']); await asyncio.sleep(.05)
    await s.walk(0, 0)
  async def revive(s): await s.dead()
  # ---- people and errands ----
  async def at(s, who, q=None, secs=300):   # walk to a person (their place is on the map and in the journal), press E, and have their window
    t = time.time()
    while time.time() - t < secs:
      v = await s.eye()
      if v['ghost']: await s.dead(); continue
      p = await s.p.evaluate("([n, q]) => { const S = __SF, e = S.ents.find(e => e.kind === 'npc' && !e.gone && (e.name || '').startsWith(n)); if (e) return [e.x, e.y]; const w = null, g = [...(window.__ONLINE.world.givers || []), ...(window.__ONLINE.world.teachers || []), ...(window.__qaPosts || [])].find(g => (g.name || '').startsWith(n)); return g ? [g.x, g.y] : w ? [w.x, w.y] : null; }", [who, q])
      if not p: p = v['to'] and [v['to']['x'], v['to']['y']]
      if not p: s.say('nobody says where', who, 'is'); return False
      if math.hypot(v['x'] - p[0], v['y'] - p[1]) > 420 and await s.gateto(p): continue   # as the arrow says for such a way: the moongate
      r = await s.go(p[0], p[1], 1.9, 200, lambda q: False)
      if r == 'blocked' and math.hypot(v['x'] - p[0], v['y'] - p[1]) > 60 and await s.gateto(p): continue
      if r != 'there': s.say('to', who, r); await asyncio.sleep(1); continue
      await s.shut(); await s.key('e', 1); v = await s.eye()
      if v['panel'] and v['panel'] != 'craft' and v['talk'] and v['talk'].startswith(who): s.mark('spoke to a person', who=v['talk']); return True
      s.ev('talkmiss', who=who, got=[v['panel'], v['talk']], last=s.lines[-2:], tip=v['tip']); await s.shut()
      if 'onto the stairs' in ' '.join(s.lines[-1:]): await s.go(p[0], p[1], .3, 20, lambda q: math.hypot(q['x'] - p[0], q['y'] - p[1]) > 60); await asyncio.sleep(1); continue
      e = await s.p.evaluate("n => { const S = __SF, e = S.ents.find(e => e.kind === 'npc' && !e.gone && (e.name || '').startsWith(n)); if (!e) return null; const q = S.pxOf(e.x, e.y); return [(q[0] - S.CAM.x) / S.CAM.f, (q[1] - S.CAM.y) / S.CAM.f]; }", who)
      if e: await s.p.mouse.dblclick(e[0], e[1] - 20); await asyncio.sleep(1); v = await s.eye()
      if v['panel'] and v['panel'] != 'craft' and v['talk'] and v['talk'].startswith(who): s.say('E beside', who, 'did not open their window; a double-click did'); return True
    return False
  async def gateto(s, p):   # no way on foot: the nearest moongate, and from there the one nearest to where we are going
    g = await s.p.evaluate("p => { const S = __SF, P = S.P, L = S.ANN.gates.map((g, i) => [g.x, g.y, g.n, i]), d = (a, x, y) => Math.hypot(a[0] - x, a[1] - y), by = (x, y) => [...L].sort((a, b) => d(a, x, y) - d(b, x, y))[0]; return [by(P.x, P.y), by(p[0], p[1])]; }", p)
    if g[0][3] == g[1][3]: return False
    r = await s.go(g[0][0], g[0][1], 1.6, 240, lambda q: False); await s.key('e', 1); k = await s.ck(f'#panel [data-a=mgto][data-i="{g[1][3]}"]', 3); v = await s.eye(); s.say('by moongate from', g[0][2], 'to', g[1][2], r, k, 'now at', round(v['x']), round(v['y'])); await s.shut(); return k
  async def take(s, q, who):
    v = await s.eye()
    if (v['q'].get(q) or ['none'])[0] != 'none': return v['q'][q][0] == 'active'
    if not await s.at(who, q): return False
    if not await s.p.locator(f'#panel [data-a=gqacc][data-q={q}]').count(): await s.ck('#panel [data-a=tab][data-t=work]')
    await s.ck(f'#panel [data-a=gqacc][data-q={q}]', 1.2); v = await s.eye(); ok = (v['q'].get(q) or ['none'])[0] == 'active'; s.say(q, 'accepted' if ok else 'NOT ACCEPTED ' + str(v['panel']) + ' ' + str(s.lines[-2:]), '|', v['line']); await s.shut(); return ok
  async def pay(s, q, who):
    for _ in range(2):
      v = await s.eye()
      if (v['q'].get(q) or [''])[0] == 'done': return True
      if not await s.at(who, q): return False
      await s.ck(f'#panel [data-a=gqmore][data-q={q}]', 1); await s.ck(f'#panel [data-a=gqclaim][data-q={q}]', 1.4); v = await s.eye()
      if (v['q'].get(q) or [''])[0] == 'done': await s.shut(); return True
      s.say(q, 'not paid', v['q'].get(q), s.lines[-2:]); await s.pic('nopay-' + q); await s.shut()
    return False
  def step(s, v, q): return v['q'].get(q, ['none', ''])
  async def quest(s, q, who, work):   # accept, do the work, hand it in; says how long it took and what it paid
    t, v = time.time(), await s.eye(); g = v['gold']
    if s.step(v, q)[0] == 'done': return True
    if not await s.take(q, who): return False
    try: r = await work()
    except Gone: raise
    ok = await s.pay(q, who) if s.step(await s.eye(), q)[0] != 'done' else True; v = await s.eye(); s.say(f"{q} {'PAID' if ok else 'UNFINISHED'} in {time.time() - t:.0f}s, gold {g} to {v['gold']}, then: {v['line']}"); s.ev('quest', q=q, ok=ok, secs=round(time.time() - t), gold=v['gold'] - g); return ok
  def moved(s, q, p0): return lambda v: s.step(v, q)[0] == 'done' or s.step(v, q)[1] != p0
  async def ready(s, q): return await s.p.evaluate("q => __SF.gqReady(q)", q)
  async def kills(s, q, types, secs, spell=None):
    v = await s.eye(); t = time.time()
    while time.time() - t < secs and not await s.ready(q):
      if await s.hunt(lambda m: m['type'] in types or m['quest'], lambda v: False, 25, spell): break
  async def buy(s, who, item, n=1):
    if not await s.at(who): return False
    await s.ck('#panel [data-a=tab][data-t=buy]'); g = (await s.eye())['gold']
    for i in range(n // 10 + n % 10): await s.ck(f'#panel [data-a=buy][data-id="{item}"][data-n="{10 if i < n // 10 else 1}"]', .6)
    v = await s.eye(); s.say('bought' if v['gold'] < g else 'COULD NOT BUY', item, 'x', n, 'for', g - v['gold'], s.lines[-1:]); v['gold'] < g and s.mark('purchase', item=item); await s.shut(); return v['gold'] < g
  async def sellall(s, who, keep=()):
    if not await s.at(who): return
    await s.ck('#panel [data-a=tab][data-t=sell]'); g = (await s.eye())['gold']; n = 0
    ids = await s.p.evaluate("k => [...document.querySelectorAll('#panel [data-a=sell]')].filter(b => b.dataset.all || 1).map(b => b.dataset.u).filter(u => { const i = __SF.P.pack.items.find(i => String(i.uid) === u); return i && !k.includes(i.id); })", list(keep))
    for u in list(dict.fromkeys(ids))[:12]: n += bool(await s.ck(f'#panel [data-a=sell][data-u="{u}"][data-all]', .5) or await s.ck(f'#panel [data-a=sell][data-u="{u}"]', .5))
    v = await s.eye(); s.say('sold', n, 'things to', who, 'for', v['gold'] - g); v['gold'] > g and s.mark('sale'); await s.shut()
  async def learn(s, who, k):
    if not await s.at(who): return
    await s.ck('#panel [data-a=tab][data-t=learn]'); v = await s.eye(); r = await s.ck(f'#panel [data-a=train][data-k={k}]', 1); w = await s.eye(); s.say('lesson', k, v['skills'].get(k), 'to', w['skills'].get(k), 'for', v['gold'] - w['gold'], '' if r else 'NO LESSON BUTTON', s.lines[-1:]); await s.shut()
  async def learnspell(s, who, item, onbar=True):   # a scroll bought and learnt when the purse allows it; the new spell's key, if the bar has a free slot for it
    if not await s.at(who): return None
    p = await s.p.evaluate("i => { const b = document.querySelector(`#panel [data-a=buy][data-id=\"${i}\"]`); return b ? b.closest('.row').innerText : null; }", item); s.say('scroll on offer', item, p, 'gold', (await s.eye())['gold'])
    if not await s.buy(who, item): return None
    r = await s.useid(item); r2 = await s.ck('[data-a=mlearn], button:has-text("Learn")'); s.say('scroll learnt', item, r, r2, s.lines[-2:]); await s.shut()
  async def useid(s, id):   # open the bag, click the thing, press its first button
    await s.shut(); await s.key('b', .5); u = await s.p.evaluate("id => (__SF.P.pack.items.find(i => i.id === id) || {}).uid", id)
    if u is None: await s.shut(); return False
    return await s.ck(f'#panel [data-u="{u}"]', .5)
  async def wearall(s):
    v = await s.eye(); L = await s.p.evaluate("() => { const S = __SF, P = S.P, SF = S.SF; return P.pack.items.filter(i => SF.EQ.isGear(i.id) && !(SF.ITEMS[i.id] || {}).wpn && !P.equip[(SF.EQ.slotOf ? SF.EQ.slotOf(i.id) : '')]).map(i => [i.id, i.uid]); }")
    for id, u in L[:5]: await s.shut(); await s.key('b', .5); await s.ck(f'#panel [data-u="{u}"]', .5); r = await s.ck(f'[data-a=equip][data-u="{u}"]', .8); s.ev('wear', id=id, ok=r, last=s.lines[-1:]); r and s.mark('first piece worn', item=id)
    await s.shut()
  async def reconnect(s):   # the line is lost: the page is closed and opened again
    a = await s.eye(); s.say('reloads the page at', round(a['x']), round(a['y'])); await s.walk(0, 0); t = time.time(); await s.p.reload(); await s.enter(); await s.p.evaluate('p => { window.__qaPosts = p; }', s.posts); await asyncio.sleep(3); b = await s.eye()
    diff = {k: [a[k], b[k]] for k in ('gold', 'hp', 'armed', 'track', 'line') if a[k] != b[k]}; pa, pb = [sorted(i[:2] for i in x['pack']) for x in (a, b)]
    s.say(f'back in after {time.time() - t:.0f}s, moved {math.hypot(a["x"] - b["x"], a["y"] - b["y"]):.1f} m, pack same {pa == pb}, worn same {[e[0] for e in a["eq"].values()] == [e[0] for e in b["eq"].values()]}, skills same {a["skills"] == b["skills"]}, differs: {diff}'); await s.pic('reconnected')
  async def enter(s):
    try:   # after a reload the title page comes first, as for a player
      t = time.time()
      while not await s.p.locator('[data-c=on-play]').count() and time.time() - t < 50:
        b = s.p.get_by_role('button', name='Play Online')
        if await b.count(): await b.last.click(timeout=5000)
        await asyncio.sleep(1)
      await s.p.locator('[data-c=on-play]').first.click(timeout=60000)
    except Exception as e:
      s.say('no play button after reload', str(e)[:80], (await s.p.evaluate('document.body.innerText'))[:300])
    await s.p.wait_for_function("window.__ONLINE && __ONLINE.world && __ONLINE.state.lobby.status === 'connected' && __ONLINE.world.ps && window.__SF && __SF.P", timeout=90000)
# ================= the journeys =================
HALE, KING = 'Sergeant-at-arms Roderic Hale', 'Lord Scottish'
async def opening(s, letter='return'):   # what every newcomer is led through: rats, the Big One, the king, the letter
  s.ending = letter
  try: ok = await s.adventure()
  except Gone: raise
  except Exception as e: s.say('opening stopped', repr(e)[:300]); ok = False
  await s.walk(0, 0); s.say('opening', 'complete' if ok else 'INCOMPLETE', getattr(s, 'ok', None)); await s.wearall()
async def yard(s, spell=None): await s.kills('BW1', ['rat'], 200, spell)
async def far_hunts(s, spell=None):   # what a fighter hunts once the lessons are done: the haunts around, the nearest first, in turn, home with the loot now and then
  n, home = -1, None
  while True:
    v = await s.eye(); n += 1
    regs = min(next((i[1] for i in v['pack'] if i[0] == g), 0) for g in ('nightshade', 'black_pearl'))
    if n % 4 == 3 or spell and regs < 3 or v['band'] < 3 and v['gold'] > 25 or s.kind == 'archer' and v['arrows'] < 15:
      if s.kind != 'explorer':
        await sell_round(s); v['band'] < 10 and v['gold'] > 25 and await s.buy('Wendel Crane', 'bandage', 8)
        if s.kind == 'archer' and v['arrows'] < 40: await s.buy('Ewart Yarrow', 'arrow', 40)
        if s.kind == 'mage':
          for g in ('nightshade', 'black_pearl'):
            if next((i[1] for i in v['pack'] if i[0] == g), 0) < 10: await s.buy('Nim Halloway', g, 20 if v['gold'] > 220 else 10)
          v = await s.eye()
          if v['gold'] < 50 and next((i[1] for i in v['pack'] if i[0] == 'black_pearl'), 0) < 3:   # no reagents and no money for them: the town's other small errands, once, then the fists
            s.mark('out of money and reagents'); s.say('out of money and reagents: gold', v['gold'], 'pack', [i[:2] for i in v['pack']])
            if not getattr(s, 'odd', 0):
              s.odd = 1; await s.quest('TJ1', 'Edwin Hartwood', lambda: gather(s, 'TJ1', 300)); await s.quest('CR1', 'Edwin Hartwood', lambda: craft(s, 'CR1', 'crook')); await s.quest('BD1', 'Brother Cael', lambda: binds(s)); continue
            spell = None
          else: spell = spell or s.k1
    L = await lairs(s); L = L or [(330, 860)]; h = L[n % len(L)]; s.ev('roam', line=v['line'], to=h)
    ok = await s.hunt(lambda m: not m['calm'] and m['type'] != 'horse' and (m['diff'] or 0) < 45 and m['d'] < 18, lambda v: bool(spell) and (v['mana'] < 8 or not all(any(i[0] == g for i in v['pack']) for g in ('nightshade', 'black_pearl'))), 100, spell, lambda v: (h[0], h[1], 'a haunt'))
    if spell and (await s.eye())['mana'] < 15:   # meditate from the bar
      i = await s.p.evaluate("() => __SF.P.hotbar.findIndex(h => h && h.k === 'act' && h.id === 'meditate')"); m0 = (await s.eye())['mana']; await s.key('1234567890-='[i], .5); await asyncio.sleep(14); s.ev('meditate', frm=m0, to=(await s.eye())['mana'], last=s.lines[-1:])
async def sell_round(s):
  v = await s.eye(); junk = [i for i in v['pack'] if i[0] not in ('gold', 'bandage', 'journal', 'cookedmeat', 'arrow', 'spellbook') and not i[4]]
  if len(junk) >= 5: await s.sellall('Hal Brightwater', keep=('bandage', 'arrow', 'cookedmeat', 'garlic', 'ginseng', 'black_pearl', 'spider_silk', 'nightshade', 'mandrake_root', 'sulfurous_ash', 'blood_moss', 'pickaxe', 'tongs', 'spellbook', 'journal'))
J.sell_round = sell_round
async def melee(s):
  await opening(s); await s.quest('BW1', 'BW1' and HALE, lambda: yard(s)); await s.quest('CG1', HALE, lambda: s.kills('CG1', ['skeleton'], 400))
  await s.learn('Brother Cael', 'anatomy'); await s.quest('BD1', 'Brother Cael', lambda: binds(s)); await s.sellall('Hal Brightwater', keep=('bandage', 'cookedmeat')); await s.buy('Hester Vane', 'buckler'); await s.wearall()
  await s.reconnect(); await s.quest('FT1', HALE, lambda: s.kills('FT1', ['bandit', 'footpad', 'brigand'], 900)); await s.wearall(); await s.repair_all(); await s.quest('BN2', 'Ranger-captain Hale', lambda: s.kills('BN2', ['wolf'], 700)); await far_hunts(s)
async def binds(s):
  t = time.time()
  while time.time() - t < 400 and not await s.ready('BD1'):
    v = await s.eye()
    if v['hp'] < v['max'] - 1 and not v['bandaging']: await s.key('f', .5); await asyncio.sleep(3); continue
    if v['bandaging']: await asyncio.sleep(1); continue
    await s.hunt(lambda m: m['type'] in ('rat',), lambda v: v['hp'] < v['max'] - 2, 60)
async def repair_all(s):   # a keeper mends worn gear for gold
  if not await s.at('Tobias Ironhand'): return
  await s.ck('#panel [data-a=tab][data-t=repair]'); n = await s.p.locator('#panel [data-a=nrepair]').count(); g = (await s.eye())['gold']; await s.pic('repair'); r = await s.ck('#panel [data-a=nrepair]'); s.say('repairs offered', n, 'paid', g - (await s.eye())['gold'], s.lines[-1:]); await s.shut()
J.repair_all = repair_all
async def spellkey(s, sid):   # the key of a spell on the bar
  i = await s.p.evaluate("n => __SF.P.hotbar.findIndex(h => h && h.k === 'spell' && __SF.SF.SPELL[h.id].n === n)", sid); return '1234567890-='[i] if 0 <= i < 12 else None
async def mage(s):
  await opening(s, 'sell'); k = await spellkey(s, 'Arcane Arrow'); mend = await spellkey(s, 'Lesser Mend'); s.mend, s.k1 = mend, k; s.say('keys', k, mend)
  async def cast():
    await s.walk(0, 0); v = await s.eye()
    for _ in range(6):
      if await s.ready('MG1'): return
      await s.p.keyboard.press(mend or k); await asyncio.sleep(2.5); v = await s.eye(); await s.p.keyboard.press(mend or k); await asyncio.sleep(1.2); s.ev('cast', line=s.lines[-2:], held=v['held'])
  await s.quest('MG1', 'Magister Vell Arrant', cast); await s.quest('VY1', 'Magister Vell Arrant', lambda: gates(s)); await s.reconnect()
  await s.buy('Nim Halloway', 'nightshade', 20); await s.buy('Nim Halloway', 'mandrake_root', 10); await s.learnspell('Magister Vell Arrant', 'scroll.29'); await study(s)   # a circle IV spell: what the game now says would teach
  async def lamps():
    for _ in range(9):
      v = await s.eye()
      if 'Cast' not in (v['line'] or ''): break
      await cast()
    await s.at('Astronomer Iska')
  await s.quest('ML1', 'Magister Orrin', lamps); await s.buy('Nettle', 'mandrake_root', 10); await study(s); await far_hunts(s, k)
async def study(s):   # the new spell from the book itself, on yourself, till the reagents or the mind run out; what does it teach?
  a = (await s.eye())['skills'].get('magery'); n = 0
  for _ in range(12):
    if (await s.eye())['mana'] < 12: await asyncio.sleep(30); continue
    await s.shut(); await s.ck('button:text-is("Spells")') ; await asyncio.sleep(.5); await s.ck('#panel [data-a=mtab][data-c="4"]'); r = await s.ck('#panel [data-a=mcast][data-s="magery.29"]', 2.2); await s.shut(); v = await s.eye()
    if not r: s.say('no such spell in the book', s.lines[-2:]); break
    if v['held']:
      n += 1; await s.p.mouse.click(550, 350)
      await asyncio.sleep(.8)
      if (await s.eye())['held']: await s.key('Escape', .4)
  s.say('studied', n, 'casts; Magery', a, 'to', (await s.eye())['skills'].get('magery'), s.lines[-3:])
async def gates(s):   # the public moongate: walk into the shimmer, choose a town, come back
  for n in range(2):
    v = await s.eye(); t = v['to']
    if await s.ready('VY1'): return
    g = await s.p.evaluate("() => { const S = __SF, P = S.P; return S.ANN.gates.map(g => [g.x, g.y, g.n]).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y))[0]; }"); s.say('arrow', t, 'gate', g); r = await s.go(g[0], g[1], 1.6, 240, lambda q: False)
    await s.key('e', 1); await s.pic(f'gate{n}'); sel = '#panel [data-a=mgto]'; r2 = await s.ck(sel, 3); u = await s.eye(); s.say('gate', r, r2, 'now at', round(u['x']), round(u['y']), s.lines[-2:]); await s.shut()
async def archer(s):
  await opening(s); await s.quest('FT1', HALE, lambda: s.kills('FT1', ['bandit'], 900)); await s.wearall(); await s.quest('TJ1', 'Edwin Hartwood', lambda: gather(s, 'TJ1', 300)); await s.quest('CR1', 'Edwin Hartwood', lambda: craft(s, 'CR1', 'crook'))
  await s.learn('Ewart Yarrow', 'bowcraft'); await s.buy('Ewart Yarrow', 'arrow', 30); await s.reconnect(); await s.quest('WM1', HALE, lambda: war(s)); await s.quest('BD1', 'Brother Cael', lambda: binds(s)); await far_hunts(s)
async def war(s): await s.key('Tab', 1); await s.key('Tab', 1)
async def gather(s, q, secs):   # walk to where the arrow points, press E there and again until the work is counted
  t, spots = time.time(), 0; g0 = (await s.eye())['q'].get(q)
  while time.time() - t < secs:
    v = await s.eye()
    if v['ghost']: await s.dead(); continue
    if await s.ready(q) or v['q'].get(q, ['', ''])[1] != g0[1] and v['q'][q][0] == 'active' and not re.search(r'Fell|Mine|Land|fish|ore', v['line']): return True
    foe = [m for m in v['mons'] if m['d'] < 5 and not m['calm']]
    if foe: await s.fight1(foe[0], 60); continue
    if v['to']:
      r = await s.go(v['to']['x'], v['to']['y'], 1.6, 120, lambda q: False)
      if r in ('blocked',): spots += 1; s.say('no way to the work at', v['to'], v['line']); await asyncio.sleep(2)
    n0 = len(s.lines); await s.key('e', .8); u = await s.eye()
    if u['panel'] and u['panel'] != 'journal': s.ev('gather panel', p=u['panel'], tip=v['tip']); await s.shut()
    for _ in range(14):
      if not (await s.eye())['task']: break
      await asyncio.sleep(.5)
    s.ev('stroke', line=v['line'], got=s.lines[n0:][-3:]); 
    if spots > 4: return False
  s.say('gathering', q, 'ran out of time', (await s.eye())['line']); return False
async def craft(s, q, out, tries=8, n=1):   # at the station the arrow shows: E, find the recipe by its name, Make
  for i in range(tries):
    v = await s.eye()
    if q and (await s.ready(q) or not re.search(r'[Ff]orge |[Mm]ake |[Cc]ook |[Ss]melt|[Mm]end', v['line'])): return True
    if v['to'] and math.hypot(v['to']['x'] - v['x'], v['to']['y'] - v['y']) > 1.7: r = await s.go(v['to']['x'], v['to']['y'], 1.6, 200, lambda q: False); r == 'there' or s.say('to the station:', r, v['to'])
    if (await s.eye())['panel'] != 'craft': await s.key('e', .9)
    if (await s.eye())['panel'] != 'craft': s.say('E at the station gave', (await s.eye())['panel'], s.lines[-2:]); await s.shut(); continue
    await s.make(out, n)
  await s.shut(); return False
async def make(s, out, n=1):
  rid = await s.p.evaluate("o => (__SF.SF.RECIPES.find(r => r.out === o) || {}).id", out); sel = f'#panel [data-a=crec][data-r="{rid}"]'
  if not await s.p.locator(sel).count():
    name = await s.p.evaluate("o => (__SF.SF.ITEMS[o] || {}).n || o", out)
    if await s.p.locator('#panel input[type=search], #panel input').count(): await s.p.locator('#panel input[type=search], #panel input').first.fill(name); await asyncio.sleep(.5)
    
  r = await s.ck(sel, .5); n0 = len(s.lines); r2 = await s.ck(f'#panel [data-a=cmake][data-n="{n}"]', 1); r2 or await s.pic('nomake-' + out)
  for _ in range(40):
    if not (await s.eye())['task']: break
    await asyncio.sleep(.5)
  await asyncio.sleep(3); s.ev('make', what=out, picked=r, pressed=r2, got=s.lines[n0:][-3:]); s.lines[n0:] and s.mark('crafted', line=s.lines[-1]); return r2
J.make = make
async def tamer(s):
  await opening(s, 'keep'); await s.quest('TM1', 'Rolf Tanager', lambda: tame(s, 'TM1', ['hare', 'rat'], 400)); await s.quest('ST1', 'Rolf Tanager', lambda: stable(s, 'ST1'))
  await s.quest('TM2', 'Wat', lambda: tame(s, 'TM2', ['horse'], 900)); await ride(s); await s.quest('RD1', 'Bree Holloway', lambda: rd1(s)); await s.reconnect(); s.say('pets after reconnect', (await s.eye())['mine'])
  while True:   # a stronger beast, then hunting beside it
    await tame(s, None, ['grey_wolf', 'timber_wolf', 'wolf', 'black_bear', 'bear', 'brown_bear', 'great_hart', 'horse', 'deer', 'boar'], 240); await petfight(s, 240)
async def lairs(s, types=None, far=330):   # where such creatures live, the nearest first (a player reads the map and the minimap's dots)
  return await s.p.evaluate("([types, far]) => { const S = __SF, P = S.P, M = S.MON; return S.SPAWNS.filter(q => q.max > 0 && Math.hypot(q.x - P.x, q.y - P.y) < far && (types ? types.includes(q.type) : !(M[q.type] || {}).passive && ((M[q.type] || {}).diff || 99) < 40)).map(q => [q.x, q.y]).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y)).slice(0, 8); }", [types, far])
async def tame(s, q, types, secs):
  hard = s.hard = getattr(s, 'hard', set())   # kinds the game said are beyond this tamer still
  t, had, miss = time.time(), len((await s.eye())['mine']), 0
  while time.time() - t < secs:
    v = await s.eye(); types = [k for k in types if k not in hard]
    if v['ghost']: await s.dead(); continue
    if q and await s.ready(q): return True
    if not q and len(v['mine']) > had: s.say('tamed', v['mine'][-1]['name']); return True
    c = [m for m in v['mons'] if m['type'] in types and m['nid'] not in s.noloot]
    if not c:
      to = v['to'] if q else None
      if not q: L = await lairs(s, types); s.li = getattr(s, 'li', -1) + 1; to = {'x': L[s.li % len(L)][0], 'y': L[s.li % len(L)][1]} if L else None; to or s.say('no such beast near', round(v['x']), round(v['y']))
      if not q and not to: return False
      if not to: await asyncio.sleep(1); continue
      r = await s.go(to['x'], to['y'], 3, 90, lambda q: False); miss += r != 'there'; await asyncio.sleep(1)
      if miss > 5: s.say('no way to an animal', to); return False
      continue
    m = c[0]
    if m['d'] > 2.4: 
      if m['los'] and m['d'] < 7: await s.walk(m['x'] - v['x'], m['y'] - v['y']); await asyncio.sleep(.08)
      else: await s.go(m['x'], m['y'], 2, 5, lambda q: False)
      continue
    await s.walk(0, 0)
    if await s.p.evaluate('() => __SF.P.war'): await s.key('Tab', .3)   # in the war stance the click that chooses an animal strikes it
    if not (v['sel'] and v['sel'].get('nid') == m['nid']) and not await s.pick(m): continue
    n0 = len(s.lines); r = await s.ck('[data-a=abil][data-id=tame]', .6) or (await s.ck('[data-a=tfmore]', .4) and await s.ck('[data-a=abil][data-id=tame]', .6))
    for _ in range(40):
      if not (await s.eye())['task']: break
      await asyncio.sleep(.5)
    await asyncio.sleep(3.2); s.ev('tame', who=m['name'], type=m['type'], btn=r, got=s.lines[n0:][-4:]); s.mark('taming tried')
    if not q and any('too many followers' in l for l in s.lines[n0:]): s.say('pets fill every slot'); return False
    if any('no chance of taming' in l for l in s.lines[n0:]): hard.add(m['type']); s.say('too hard still:', m['name'])
    if any(re.search(r'accepts you|is yours|You tame|follows you', l) for l in s.lines[n0:]): s.mark('animal tamed', who=m['name'])
  s.say('taming ran out of time', q, (await s.eye())['line']); return False
async def stable(s, q):
  for _ in range(4):
    if await s.ready(q): return True
    if not await s.at('Rolf Tanager' if q == 'ST1' else 'Bree Holloway'): return False
    await s.ck('#panel [data-a=tab][data-t=learn]'); a = await s.ck('#panel [data-a=stablein]', 1.5); a or await s.ck('#panel [data-a=stableout]', 1.5); s.say('stable', 'in' if a else 'out', s.lines[-2:], (await s.eye())['line']); await s.pic('stable'); await s.shut()
async def ride(s):
  v = await s.eye(); h = next((m for m in v['mine'] if m['type'] == 'horse'), None); s.say('horse', h)
  if not h: return
  await s.go(h['x'], h['y'], 1.5, 20, lambda q: False); await s.key('r', 1.5); s.say('rides', await s.p.evaluate('() => !!(__SF.P.mount || __SF.P.riding)'), s.lines[-2:]); await s.pic('ride')
async def rd1(s):   # already in the saddle: down and up again counts on the old build
  if await s.p.evaluate('() => !!(__SF.P.mount || __SF.P.riding)'): await s.key('r', 1.5); s.say('gets down:', s.lines[-1:], (await s.eye())['line'])
  if (await s.eye())['line'].startswith('Ride'): await ride(s); await s.key('r', 1.5)
  await stable(s, 'RD1')
async def petfight(s, secs):
  t = time.time()
  while time.time() - t < secs:
    v = await s.eye()
    if v['ghost']: return await s.dead()
    if not v['mine']: return
    c = [m for m in v['mons'] if not m['calm'] and (m['diff'] or 0) < 40]
    if not c:
      L = await lairs(s); s.li = getattr(s, 'li', -1) + 1; P = L[s.li % len(L)] if L else (330, 860)
      await s.go(P[0], P[1], 4, 20, lambda q: bool([1 for m in q.get('mons', [])])); continue
    if c[0]['d'] > 9: await s.near(c[0], 8, 10); continue
    if await s.pick(c[0]): r = await s.ck('[data-a=petcmd][data-c=attack]', 1); s.ev('petattack', who=c[0]['name'], btn=r, last=s.lines[-1:])
    for _ in range(30):
      v = await s.eye()
      if c[0]['nid'] not in [m['nid'] for m in v['mons']]: s.mark('pet kill', who=c[0]['name']); break
      await s.heal(v); await asyncio.sleep(1)
    await s.loot()
async def smith(s):
  await opening(s, 'keep'); await s.quest('FI1', 'Greta Delve', lambda: fi1(s)); await s.quest('ED1', 'Tobias Ironhand', lambda: craft(s, 'ED1', 'dagger')); await s.quest('RP1', 'Tobias Ironhand', lambda: mend(s))
  await s.reconnect(); n = 0
  while True:   # the trade: dig, smelt, forge what sells, sell it, and buy lessons with it
    n += 1; ore = sum(i[1] for i in (await s.eye())['pack'] if i[0] == 'ore'); await dig(s, 30); await smelt(s); await forge(s, n)
    await s.sellall('Rosalind Edge', keep=('bandage', 'pickaxe', 'tongs', 'ironbar', 'ore', 'cookedmeat')); v = await s.eye(); s.ev('trade round', n=n, gold=v['gold'], skills=v['skills'], pack=[i[:2] for i in v['pack']]); s.say('trade round', n, 'gold', v['gold'], 'mining', v['skills'].get('mining'), 'smithing', v['skills'].get('blacksmithy'))
    if n == 2: await orders(s)
async def fi1(s):
  for _ in range(4):
    if await s.ready('FI1'): return True
    if not await gather(s, 'FI1', 300) and not re.search('Smelt', (await s.eye())['line']): return False
    if re.search('Smelt', (await s.eye())['line']): await smelt(s)
async def dig(s, want):
  t = time.time(); f = await s.p.evaluate("() => { const S = __SF, P = S.P, o = S.TUT_SPOT, L = []; for (let y = 830; y < 870; y++) for (let x = 560; x < 640; x++) { const n = S.nodeAt(x, y); if (n && n.skill === 'mining') { for (const [a, b] of [[0, 1.4], [0, -1.4], [1.4, 0], [-1.4, 0]]) if (S.canStand(P, x + .5 + a, y + .5 + b)) { L.push([x + .5 + a, y + .5 + b]); break; } } } return L; }"); s.say('rock faces to stand at', len(f)); i, dry = 0, 0; f = f[::7]
  while f and time.time() - t < 260:
    v = await s.eye()
    if v['ghost']: await s.dead(); continue
    if sum(q[1] for q in v['pack'] if q[0] == 'ore') >= want: return
    a = f[i % len(f)]; r = await s.go(a[0], a[1], .7, 60, lambda q: False)
    if r != 'there': i += 1; continue
    for _ in range(14):
      n0 = len(s.lines); await s.key('e', .7)
      for _ in range(16):
        if not (await s.eye())['task']: break
        await asyncio.sleep(.5)
      await asyncio.sleep(3); L = ' '.join(s.lines[n0:]); s.ev('stroke', got=s.lines[n0:][-3:])
      if re.search('too heavy', L): return   # a full pack: to the forge
      if (await s.eye())['panel']: await s.shut(); break
      if re.search(r'spent|worked out|nothing left|dry|no more|full|heavy|empty|exhausted|learned all', L): break
    i += 1
async def smelt(s):
  g = await s.p.evaluate("() => { const S = __SF, P = S.P; return S.STATIONS.filter(q => q.k === 'forge').map(q => [q.x + .5, q.y + .5]).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y))[0]; }"); r = await s.go(g[0], g[1], 1.9, 120, lambda q: False); await s.key('e', .9); v = await s.eye(); await s.pic('forge') if 'forge' not in s.first else None; s.mark('forge', panel=v['panel'], reach=r)
  for _ in range(12):
    ore = sum(i[1] for i in (await s.eye())['pack'] if i[0] == 'ore')
    if not ore: break
    n0 = len(s.lines); r = await s.make('ironbar')
    for _ in range(30):
      if not (await s.eye())['task']: break
      await asyncio.sleep(.5)
    await asyncio.sleep(2); s.ev('smelt', btn=r, ore=ore, got=s.lines[n0:][-3:])
    if not r: s.say('no smelt button', s.lines[-2:]); await s.pic('nosmelt'); break
  await s.shut()
async def forge(s, n):
  g = await s.p.evaluate("() => { const S = __SF, P = S.P; return S.STATIONS.filter(q => q.k === 'anvil').map(q => [q.x + .5, q.y + .5]).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y))[0]; }"); await s.go(g[0], g[1], 1.9, 60, lambda q: False); await s.key('e', .9)
  for _ in range(10):
    bars = sum(i[1] for i in (await s.eye())['pack'] if i[0] == 'ironbar')
    if bars < 3: break
    out = await s.p.evaluate("b => { const S = __SF, SF = S.SF, P = S.P, v = P.skills.blacksmithy.v / 10; const L = SF.RECIPES.filter(r => r.station === 'anvil' && r.skill === 'blacksmithy' && (r.min || 0) <= v && !r.fixedMat && (r.lines ? r.lines.length && r.lines.every(l => l.form === 'ingot' && l.qty <= b) : r.inputs && Object.keys(r.inputs).join() === 'ironbar' && r.inputs.ironbar <= b)); const need = r => r.lines ? r.lines.reduce((n, l) => n + l.qty, 0) : r.inputs.ironbar; return L.map(r => [((SF.PRICES || {})[r.out] || 0) * (r.qty || 1) / need(r), r.out]).sort((a, b) => b[0] - a[0]).slice(0, 5); }", bars)   # what the bars alone will make, the dearest first
    if s.p and n and not getattr(s, 'told', None): s.told = 1; s.say('can be forged of bars alone:', out)
    if not out or not await s.make(out[min(n % 3, len(out) - 1)][1]): break
  await s.shut()
async def orders(s):
  if await s.at('Tobias Ironhand'): await s.ck('#panel [data-a=tab][data-t=orders]'); await s.pic('orders'); r = await s.ck('#panel [data-a=wotake]', 1); s.say('work order', r, s.lines[-1:], (await s.eye())['line']); await s.shut()
async def mend(s):
  for _ in range(5):
    v = await s.eye()
    if await s.ready('RP1'): return True
    if v['to']: await s.go(v['to']['x'], v['to']['y'], 1.7, 90, lambda q: False)
    u = await s.p.evaluate("() => (__SF.P.pack.items.find(i => i.id === 'dagger' && i.starter) || {}).uid"); await s.shut(); await s.key('b', .5); a = await s.ck(f'#panel [data-u="{u}"]', .5); r = await s.ck(f'[data-a=repair][data-u="{u}"]', 4); s.say('mending', u, a, r, s.lines[-2:]); await s.shut()
async def explorer(s):   # presses Stop tracking, then goes where it looks interesting
  await asyncio.sleep(2); await s.key('l', .5); r = await s.ck('#panel [data-a=gqtrack]'); await s.shut(); v = await s.eye(); s.say('stops tracking:', r, '| line now:', v['line'], '| tip', v['tip'])
  P = await s.p.evaluate("() => { const S = __SF, P = S.P, d = p => Math.hypot(p[0] - P.x, p[1] - P.y); const w = [[1059.5, 926.5, 'a charcoal burner’s clearing'], [1263.5, 679.5, 'a ring of waystones'], [1371.5, 719.5, 'a toll nobody voted for']], g = S.ANN.gates.map(g => [g.x, g.y, 'moongate ' + g.n]).sort((a, b) => d(a) - d(b)).slice(0, 1), t = S.STAIRS.filter(q => q.y < 1200 && q.to && Math.hypot(q.x - P.x, q.y - P.y) < 700 && !S.LEVELS.some(l => 0)).map(q => [q.x, q.y, 'stair']).sort((a, b) => d(a) - d(b)).slice(0, 12); return { w, g, t }; }"); s.say('places', P)
  route = [(336, 902, 'the north gate'), (330, 860, 'the cemetery road'), (640, 1008, 'the east road')] + [tuple(p) for p in P['w']] + [(1400, 420, 'Mynoc on foot')] + [tuple(p) for p in await s.p.evaluate("() => __SF.ANN.gates.filter(g => /Mynoc/.test(g.n)).map(g => [g.x, g.y, 'moongate ' + g.n])")]
  for x, y, n in route:
    for _ in range(4):
      v = await s.eye()
      if v['ghost']: await s.dead(); continue
      if math.hypot(v['x'] - x, v['y'] - y) < 4: break
      c = [m for m in v['mons'] if m['d'] < 9 and (m['diff'] or 0) < 40 and not m['calm']]
      if c: await s.fight1(c[0], 80); await s.loot(); await s.rest(.7, 40); continue
      r = await s.go(x, y, 3.5, 200, lambda q: False); s.say('to', n, r)
    await s.pic('at-' + re.sub(r'\W+', '-', n)[:30]); await s.key('e', 1.2); v = await s.eye(); s.say(n, '| E gave', v['panel'], '|', s.lines[-2:]); await s.ck('#panel [data-a=takeall]', 1)
    if n.startswith('moongate'): await s.pic('moongate'); await s.ck('#panel [data-a=mgto]', 3); u = await s.eye(); s.say('the gate took me to', round(u['x']), round(u['y'])); s.mark('another town')
    await s.shut()
  await s.reconnect(); town = await s.p.evaluate("() => { const S = __SF, P = S.P; const L = [...(window.__ONLINE.world.givers || [])].filter(g => Math.hypot(g.x - P.x, g.y - P.y) < 160); return L.map(g => [g.x, g.y, g.name]); }"); s.say('people of the new town', [t[2] for t in town])
  for x, y, n in town[:4]: await s.at(n.split(',')[0]); await s.ck('#panel [data-a=tab][data-t=buy]'); s.say(n, (await s.eye())['panel']); await s.shut()
  H = [(q[0], q[1]) for q in await s.p.evaluate("() => { const S = __SF, P = S.P; return S.SPAWNS.filter(q => q.max > 0 && ((S.MON[q.type] || {}).diff || 99) < 45 && !(S.MON[q.type] || {}).passive && Math.hypot(q.x - P.x, q.y - P.y) < 260).map(q => [q.x, q.y, q.type]).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y)).slice(0, 8); }")]; i = 0
  while True: i += 1; h = H[i % len(H)] if H else (330, 860); await s.hunt(lambda m: not m['calm'] and (m['diff'] or 0) < 45, lambda v: False, 150, None, lambda v: (h[0], h[1], 'a haunt'))
async def returning(s):   # skills, gear and bank from months of play; what works on coming back?
  v = await s.eye(); s.say('comes back as', v['skills'], [e[0] for e in v['eq'].values()], 'line:', v['line'], 'tip:', v['tip']); await s.pic('back')
  L = await s.p.evaluate("() => __SF.P.pack.items.filter(i => __SF.SF.EQ.isGear(i.id)).map(i => [i.id, i.uid])")
  for id, u in L: await s.shut(); await s.key('b', .5); await s.ck(f'#panel [data-u="{u}"]', .5); r = await s.ck(f'[data-a=equip][data-u="{u}"]', .8); s.ev('wear', id=id, ok=r, last=s.lines[-1:])
  await s.shut(); await s.key('c', .8); await s.pic('doll'); await s.key('c', .3); await s.key('Escape'); s.say('wears', (await s.eye())['eq'])
  if await s.at('Aldous Penwright'): await s.pic('bank'); g = (await s.eye())['gold']; a = await s.ck('#panel [data-a=depgold]', 1.2); g2 = (await s.eye())['gold']; b = await s.ck('#panel [data-a=wd]', 1.2); s.say('bank: deposit', a, g, 'to', g2, 'withdraw', b, (await s.eye())['gold'], s.lines[-2:]); await s.shut()
  await s.buy('Wendel Crane', 'bandage', 10); await s.learn(HALE, 'parrying'); await repair_all(s); await s.quest('FT1', HALE, lambda: s.kills('FT1', ['bandit'], 500)); await s.reconnect()
  st = await s.p.evaluate("() => { const S = __SF, P = S.P; return S.STAIRS.filter(q => !S.LEVELS.some(l => q.x >= l.x0 && q.x < l.x0 + 90 && q.y >= l.y0 && q.y < l.y0 + 90)).map(q => [q.x + .5, q.y + .5, q.to.x, q.to.y]).filter(q => S.LEVELS.some(l => q[2] >= l.x0 && q[2] < l.x0 + 90 && q[3] >= l.y0 && q[3] < l.y0 + 90)).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y)); }"); s.say('dungeon stairs', st[:6])
  if st:
    r = await s.go(st[0][0], st[0][1], .8, 400, lambda q: q['y'] > 1e5); await asyncio.sleep(2); await s.key('e', 2); v = await s.eye(); s.say('stair', r, 'at', round(v['x']), round(v['y']), s.lines[-2:]); await s.pic('dungeon'); s.mark('dungeon')
    H = await s.p.evaluate("() => { const S = __SF, P = S.P; return S.SPAWNS.filter(q => q.max > 0 && Math.hypot(q.x - P.x, q.y - P.y) < 90).map(q => [q.x, q.y, q.type]); }"); i = 0; s.say('lairs here', H[:12]); t = time.time()
    while H and time.time() - t < 700: i += 1; h = H[i % len(H)]; await s.hunt(lambda m: not m['calm'] and (m['diff'] or 0) < 75, lambda v: False, 100, None, lambda v: (h[0], h[1], h[2]))
    u = await s.p.evaluate("ST => { const S = __SF, P = S.P, inn = (x, y) => S.LEVELS.some(l => x >= l.x0 && x < l.x0 + 90 && y >= l.y0 && y < l.y0 + 90); return S.STAIRS.filter(q => inn(q.x, q.y) && !inn(q.to.x, q.to.y)).sort((a, b) => Math.hypot(a.to.x - ST[0], a.to.y - ST[1]) - Math.hypot(b.to.x - ST[0], b.to.y - ST[1])).map(q => [q.x + .5, q.y + .5])[0]; }", st[0][:2])   # the way we came
    r = await s.go(u[0], u[1], .8, 200, lambda q: math.hypot(q['x'] - u[0], q['y'] - u[1]) > 150) if u else None
    if u and r == 'blocked': v = await s.eye(); await s.walk(u[0] - v['x'], u[1] - v['y']); await asyncio.sleep(1.2); await s.walk(0, 0); await asyncio.sleep(1.5)   # the last step onto the stairs
    await s.key('e', 2); v = await s.eye(); s.say('up the stairs', r, 'at', round(v['x']), round(v['y'])); await s.pic('up')
  await far_hunts(s)
async def fallen(s):   # somebody with gear to lose dies far from town, comes back for it and puts it on again
  before = sorted(i[:2] for i in (await s.eye())['pack']); L = await s.p.evaluate("() => __SF.P.pack.items.filter(i => __SF.SF.EQ.isGear(i.id)).map(i => [i.id, i.uid])")
  for id, u in L: await s.shut(); await s.key('b', .5); await s.ck(f'#panel [data-u="{u}"]', .5); await s.ck(f'[data-a=equip][data-u="{u}"]', .8)
  await s.shut(); worn = (await s.eye())['eq']; s.say('wears', worn, 'carries', before)
  F = await s.p.evaluate("() => { const S = __SF, P = S.P; return S.SPAWNS.filter(q => q.max > 0 && S.MON[q.type] && S.MON[q.type].diff >= 48 && q.x < 700 && q.y > 500 && S.MON[q.type].aggro !== 0).map(q => [q.x, q.y, q.type, S.MON[q.type].diff, Math.hypot(q.x - P.x, q.y - P.y)]).filter(q => q[4] < 900).sort((a, b) => a[4] - b[4]).slice(0, 8); }"); s.say('dangerous places', F)
  i = 0
  while not s.deaths and F: h = F[i % len(F)]; i += 1; await s.hunt(lambda m: not m['calm'], lambda v: s.deaths > 0, 150, None, lambda v: (h[0], h[1], h[2]))
  v = await s.eye(); s.say('after it all wears', v['eq'], 'carries', sorted(i[:2] for i in v['pack'])); await s.wearall(); v = await s.eye(); s.say('dressed again', v['eq'], 'same as before', {k: x[0] for k, x in v['eq'].items()} == {k: x[0] for k, x in worn.items()}); await s.pic('dressed')
# ---- past the first hour (2027-01-01): a grown mage and a grown tamer, the board's hunts, leaving the world in between, and the Winter Ledger ----
PASTS = {
  'mage2': dict(tag='Mag', x=412, y=1050, stats=[100, 25, 100], bank=2500, skills=dict(magery=900, evaluatingintelligence=850, meditation=700, resistingspells=600, macefighting=500, tactics=400, healing=400), items=[['gold', 2500], ['bandage', 60], ['black_pearl', 150], ['mandrake_root', 150], ['sulfurous_ash', 150], ['garlic', 60], ['ginseng', 60], ['spider_silk', 60], ['nightshade', 150], ['scroll.42', 1], ['leather_tunic', 1], ['leather_leggings', 1], ['leather_sleeves', 1], ['leather_gloves', 1], ['leather_gorget', 1], ['leather_cap', 1]]),
  'tamer2': dict(tag='Tam', x=412, y=1050, stats=[100, 45, 80], bank=2500, skills=dict(animaltaming=760, animallore=750, veterinary=700, macefighting=650, tactics=600, healing=600, anatomy=400), items=[['gold', 1500], ['bandage', 200], ['leather_tunic', 1], ['leather_leggings', 1]])}
POST = """const B = W.contractsOf('anniabreen'), now = Date.now(), id = () => globalThis.crypto.randomUUID(), me = id(), ac = id();
  for (const [mon, n, reward] of L) for (let i = 0; i < 2; i++) B.add({ k: 'c', id: id(), kind: 'hunt', town: 'abeerdoom', owner: me, acct: ac, by: 'Old Garret', at: now, exp: now + 6 * 864e5, reward, fee: 10, note: '', mon, n, rev: 1, dirtyBy: null, base: null, inDb: false, sent: null, gone: false });
  return B.contracts().length;"""
async def board(s, act):   # the notice board at the West Bank: take every hunt it offers, or claim
  if not await s.at('Aldous Penwright'): return 0
  await s.ck('#panel [data-a=bdopen]', 1.2); n = 0
  for _ in range(3):
    if not await s.ck(f'#panel [data-a={act}]', 1.2): break
    n += 1; s.say(act, re.sub(r'\s+', ' ', await s.p.evaluate("() => (document.querySelector('#panel .note, #panel') || {}).innerText || ''"))[:260])
  await s.pic(f'board-{act}'); await s.shut(); return n
async def counts(s): return await asyncio.to_thread(s.r.do, "const a = [...W.actors.values()].find(a => a.info && a.info.name === name); const t = a && W.contractTaken.get(a.characterId), B = W.contractsOf('anniabreen'); return t ? [...t].map(([id, n]) => { const c = B.byId.get(id); return c && !c.gone ? [c.mon, n, c.n] : null; }).filter(Boolean) : [];", name=s.who)
async def leave(s):   # out to the title by the page itself, a minute away past the linger, back in
  c0 = await counts(s); await s.reconnect(); c1 = await counts(s); s.say('hunts before and after the page was closed', c0, c1); return c0 == c1
async def huntboard(s, secs, fight):
  t = time.time()
  while time.time() - t < secs:
    open_ = [c for c in await counts(s) if c[1] < c[2]]
    if not open_: break
    L = await lairs(s, [open_[0][0]], 420); s.hb = getattr(s, 'hb', -1) + 1
    if not L: s.say('no such creature anywhere near', open_[0]); break
    h = L[s.hb % len(L)]; await fight([c[0] for c in open_], h)
  s.say('the hunts stand at', await counts(s), f'after {time.time() - t:.0f}s')
async def delve(s, q, who, mons, fight, secs=900):   # accept, follow the arrow down the stairs, put down what the step names, then talk to whom it names, and claim
  async def work():
    t = time.time(); d0 = s.deaths
    while time.time() - t < secs and not await s.ready(q):
      v = await s.eye(); m = [x for x in v['mons'] if x['type'] in mons and x['d'] < 16] or [x for x in v['mons'] if x['d'] < 6 and not x['calm']]
      if v['ghost']: await s.dead(); continue
      if s.deaths - d0 > 2: s.say(q, 'given up after three deaths'); return
      if m: await fight([x['type'] for x in m], (m[0]['x'], m[0]['y'])); continue
      if v['line'].startswith('Speak') or 'Ask ' in v['line']: await s.at(re.sub(r'.*Speak to (the )?|,.*| \(.*', '', v['line'])); continue
      if not v['to']: await asyncio.sleep(1); continue
      if math.hypot(v['to']['x'] - v['x'], v['to']['y'] - v['y']) > 420 and await s.gateto([v['to']['x'], v['to']['y']]): continue
      r = await s.go(v['to']['x'], v['to']['y'], .9, 150, lambda u: any(x['type'] in mons and x['d'] < 9 or x['d'] < 4 and not x['calm'] for x in u['mons'])); s.ev('delve', to=v['to'], r=r, line=v['line'])
      if r == 'blocked' and not await s.gateto([v['to']['x'], v['to']['y']]): await s.walk(v['to']['x'] - v['x'], v['to']['y'] - v['y']); await asyncio.sleep(1); await s.walk(0, 0)
      if r in ('there', 'blocked'): await s.key('e', 1.6); await s.shut()
  ok = await s.quest(q, who, work); s.say(q, 'finished' if ok else 'NOT FINISHED', 'deaths so far', s.deaths); return ok
LEDGER = [('WL1', 'Sister Ilse', ['sentinel', 'captain', 'bellkeeper']), ('WL2', 'Archivist Venn', ['mummy', 'false_king']), ('WL3', 'Tollin', ['earth_elemental', 'hollow_mother']), ('WL4', 'Quill', ['giant_serpent', 'gilded_wyrm'])]
async def veteran(s, fight):
  s.say('hunts posted', await asyncio.to_thread(s.r.do, POST, L=[['rat', 3, 60], ['boar', 2, 80], ['hound', 2, 90]])) if s.kind == 'mage2' else await asyncio.sleep(8)
  await board(s, 'cttake'); await leave(s); await huntboard(s, 1300, fight); await leave(s); g = (await s.eye())['gold']; n = await board(s, 'ctclaim'); s.say('hunts claimed', n)
  for q, who, mons in LEDGER:
    if not await delve(s, q, who, mons, fight): break
  await board(s, 'cttake')
  while True: await huntboard(s, 900, fight); await far_hunts(s, getattr(s, 'k1', None)) if s.kind == 'mage2' else await petfight(s, 240)
async def mage2(s):
  await s.buy('Magister Vell Arrant', 'spellbook')
  for it in ('scroll.18', 'scroll.29', 'scroll.30'): await s.learnspell('Magister Vell Arrant', it)
  r = await s.useid('scroll.42'); r2 = await s.ck('[data-a=mlearn], button:has-text("Learn")'); s.say('Aether Bolt learnt', r, r2, s.lines[-1:]); await s.shut(); await s.wearall(); await s.wearall()
  for c, sp, slot in ((6, '42', 2), (4, '30', 5), (3, '18', 3), (4, '29', 4)):   # onto the bar from the book, as the book says
    await s.shut(); await s.ck('button:text-is("Spells")') or await s.ck('button:text-is("Spells")'); await s.ck(f'#panel [data-a=mtab][data-c="{c}"]', .5); await s.ck(f'#panel [data-a=assign][data-id="magery.{sp}"]', .6); await s.ck(f'button[data-slot="{slot}"]', .5)
  await s.shut()
  k = await spellkey(s, 'Aether Bolt') or await spellkey(s, 'Forked Lightning') or await spellkey(s, 'Arcane Arrow'); s.k1 = k; s.mend = await spellkey(s, 'Greater Mend') or await spellkey(s, 'Lesser Mend'); s.say('keys', k, s.mend, await s.p.evaluate("() => __SF.P.hotbar.map(h => h && h.id)"))
  async def fight(types, h):
    await s.hunt(lambda m: m['type'] in types and m['d'] < 18, lambda v: v['mana'] < 22, 100, k, lambda v: (h[0], h[1], 'a haunt'))
    if (await s.eye())['mana'] < 60 and not [m for m in (await s.eye())['mons'] if m['d'] < 9 and not m['calm']]: i = await s.p.evaluate("() => __SF.P.hotbar.findIndex(h => h && h.k === 'act' && h.id === 'meditate')"); i >= 0 and await s.key('1234567890-='[i], .5); await asyncio.sleep(15)
  await veteran(s, fight)
async def tamer2(s):
  await s.wearall()
  for _ in range(4):
    if not await tame(s, None, ['black_bear', 'brown_bear', 'cougar', 'timber_wolf', 'grey_wolf', 'dire_wolf'], 300): break
  s.say('pets', [m['name'] for m in (await s.eye())['mine']]); await s.pic('pets')
  async def fight(types, h):
    v = await s.eye(); c = [m for m in v['mons'] if (m['type'] in types or m['d'] < 6 and not m['calm'])]
    if v['ghost']: return await s.dead()
    if not v['mine']: s.say('no pets left'); await tame(s, None, ['black_bear', 'cougar', 'timber_wolf', 'grey_wolf', 'great_hart'], 400); return
    if not c: await s.go(h[0], h[1], 4, 60, lambda u: any(m['type'] in types for m in u['mons'])); await asyncio.sleep(1); return
    if c[0]['d'] > 9 or not c[0]['los']: await s.near(c[0], 7, 10)
    if await s.pick(c[0]): r = await s.ck('[data-a=petcmd][data-c=attack]', 1); s.ev('petattack', who=c[0]['name'], btn=r, last=s.lines[-1:])
    for _ in range(30):
      v = await s.eye()
      if v['ghost'] or c[0]['nid'] not in [m['nid'] for m in v['mons']]: break
      await s.heal(v); await asyncio.sleep(1)
    await s.loot()
  await veteran(s, fight)
TRADE = {'melee': 'swordsman', 'mage': 'mage', 'archer': 'archer', 'tamer': 'tamer', 'smith': 'blacksmith', 'explorer': 'fencer'}
OLD = dict(tag='Old', x=412, y=1050, stats=[90, 70, 40], bank=2500, skills=dict(swordsmanship=780, tactics=760, healing=720, anatomy=700, parrying=300, magery=350, resistingspells=450), items=[['sword', 1], ['chain_coif', 1], ['ringmail_tunic', 1], ['ringmail_leggings', 1], ['ringmail_gloves', 1], ['kite_shield', 1], ['bandage', 60], ['gold', 400], ['repairkit', 5]])
async def one(b, kind, realm):
  ctx = await b.new_context(viewport={'width': 1100, 'height': 700}); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300])); s = J(pg, TRADE.get(kind, 'swordsman'), kind, realm); w = None; pg.on('pageerror', lambda e: s.ev('PAGEERROR', m=str(e)[:600])); pg.on('console', lambda m: m.type == 'error' and s.ev('console', m=m.text[:300]))
  try:
    who = await asyncio.to_thread(realm.do, 'return player(o)', o=OLD if kind == 'returning' else PASTS[kind] if kind in PASTS else dict(OLD, stats=[55, 35, 20], skills=dict(swordsmanship=450, tactics=350, healing=300, anatomy=250, parrying=200))) if kind in ('returning', 'fallen', *PASTS) else await asyncio.to_thread(realm.do, 'return account()'); await ctx.add_cookies([{'name': 'sf_session', 'value': who['token'], 'url': realm.url}]); await pg.goto(realm.url + '/?online=roster', timeout=120000)
    if kind not in ('returning', 'fallen', *PASTS): name = 'Q' + kind[:4] + ''.join(chr(97 + c % 26) for c in os.urandom(4)); await pg.click('[data-c=on-new]', timeout=60000); await asyncio.sleep(.5); await FA.creator(pg, TRADE[kind], name)
    else: name = who['name']
    s.who = name; await s.enter(); await asyncio.sleep(1.5); s.posts = await asyncio.to_thread(realm.do, 'return W.eco.posts.map(p => ({ name: p.name, x: p.x, y: p.y }))'); await pg.evaluate('p => { window.__qaPosts = p; }', s.posts); s.t0 = time.time(); w = asyncio.create_task(s.watch(name)); await globals()[kind](s)
  except Gone: s.say('the hour is over')
  except Exception as e: import traceback; s.say('STOPPED', repr(e)[:300], traceback.format_exc()[-900:]); await s.pic('stopped')
  try: s.check('end', await s.p.evaluate(EYE)); s.ev('END', first=s.first, kills=s.slain, deaths=s.deaths, mism=s.mism, errs=errs); print(f'[{kind}] END first {s.first} | page errors {errs[:3]} | mismatches {s.mism[:6]}', flush=True)
  except Exception as e: print(kind, 'end', e)
  if w: w.cancel()
  await ctx.close()
async def main():
  import realm as RL; os.makedirs(OUT, exist_ok=True); os.environ['LIVE'] = '1'; r = RL.Realm(int(os.environ.get('PORT', 8890))); await asyncio.to_thread(r.start)
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path=FA.CHROME, args=['--no-sandbox', '--use-gl=swiftshader'])
    try: await asyncio.gather(*(one(b, k, r) for k in JS))
    finally: r.close()
    await b.close()
if __name__ == '__main__': asyncio.run(main())
