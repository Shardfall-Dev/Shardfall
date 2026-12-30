# Two of Sergeant Hale's errands taken together (The Stolen Letter, The Cemetery Gate), played by keys only from the character creator, going
# wherever the arrow points. Says how far and how long it was from the last Accept to the last pay, and when gold came in: how much of a
# newcomer's time the walking is. The page is only read; hands and eyes are first_adventure.py's.
# usage: python3 tools/qa/hale_round.py BUILD.html [--shots DIR]
import asyncio, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); f = os.path.abspath(sys.argv[1])
import first_adventure as FA
from playwright.async_api import async_playwright
HALE = 'Sergeant-at-arms Roderic Hale'; st = "() => { const S = __SF, g = id => (S.gqAll()[id] || {}).s || 'none'; return { BW1: g('BW1'), CG1: g('CG1'), LT1: g('LT1'), gold: S.SF.count(S.P.pack, 'gold'), track: S.P.cx.track, corpse: S.ents.filter(e => e.kind === 'corpse' && /restless skeleton/.test(e.name) && !e.gone).map(e => [e.x, e.y, e.cont.items.length])[0] || null }; }"
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path=FA.CHROME, args=['--no-sandbox', '--use-gl=swiftshader']); pg = await (await b.new_context(viewport={'width': 1100, 'height': 700})).new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto('file://' + f); await pg.click('[data-c=new]'); await asyncio.sleep(.4); await FA.creator(pg, 'swordsman', 'Wren'); await pg.wait_for_function('() => window.__SF && __SF.P && __SF.gqAll().RM1', timeout=60000)
    await asyncio.sleep(1); s = FA.Bot(pg, 'swordsman', 'keys', 'return', (1100, 700)); S = lambda: pg.evaluate(st)
    async def hale(act, q):   # his window, its Work tab, the button
      want = 'active' if act == 'gqacc' else 'done'
      for _ in range(8):
        if (await S())[q] == want: return
        at = await pg.evaluate("n => { const e = __SF.ents.find(e => e.kind === 'npc' && (e.name || '').startsWith(n)); return [e.x, e.y]; }", HALE); await s.go(at[0], at[1], 1.9); await s.interact(); await asyncio.sleep(.8)
        if await pg.locator('#panel .tabs [data-t=work]').count(): await s.click('#panel .tabs [data-t=work]'); await asyncio.sleep(.4)
        sel = f'#panel [data-a={act}][data-q={q}]'
        if await pg.locator(sel).count(): await s.click(sel); await asyncio.sleep(1)
        await s.shut()
      raise RuntimeError(f'{act} {q}: no such button')
    await s.fight('Rats at the Market', lambda v: v['q']['RM1'] == 'done')
    for _ in range(3):
      v = await s.see()
      if v['q']['RM2'] == 'done': break
      if v['to']: await s.go(v['to']['x'], v['to']['y'], 5, 60, lambda v: v['foe'] and v['foe']['d'] < 10)
      await s.fight('The Big One', lambda v: v['q']['RM2'] == 'done', 45)
    await s.talk('Lord Scottish', None, lambda v: v['king'] > 0); s.say('met the king'); await asyncio.sleep(1)
    await hale('gqacc', 'LT1'); await hale('gqacc', 'BW1'); s.say('the letter and the yard taken')
    for _ in range(4):
      v = await s.see()
      if 'eturn' in v['line'] or 'Speak' in v['line']: break
      if v['to']: await s.go(v['to']['x'], v['to']['y'], 4, 60, lambda v: v['foe'] and v['foe']['d'] < 6)
      await s.fight('the yard rats', lambda v: 'rats' not in v['line'], 60)
    await hale('gqclaim', 'BW1'); await hale('gqacc', 'CG1')
    t0, last, metres, g0 = time.time(), await s.see(), 0, (await S())['gold']; gold = g0; s.say('both taken; the arrow:', last['line'])
    async def meter():
      nonlocal metres, last, gold
      while True:
        v = await pg.evaluate("() => [__SF.P.x, __SF.P.y, __SF.SF.count(__SF.P.pack, 'gold')]"); metres += math.hypot(v[0] - last['x'], v[1] - last['y']); last = {'x': v[0], 'y': v[1]}
        if v[2] != gold: s.say(f'  +{v[2] - gold} gold after {metres:.0f} m, {time.time() - t0:.0f} s'); gold = v[2]
        await asyncio.sleep(.2)
    m = asyncio.create_task(meter()); looted = False; line = ''
    while time.time() - t0 < 300:
      v = await s.see(); q = await S()
      if q['CG1'] == q['LT1'] == 'done': break
      if v['line'] != line: line = v['line']; s.say(f'{metres:.0f} m:', line[:110], '|', v['log'][-1][:130] if v['log'] else '')
      if v['ghost']: await s.revive(); continue
      if q['corpse'] and q['corpse'][2] and not looted: await s.go(q['corpse'][0], q['corpse'][1], 1.2, 20); await s.interact(); await asyncio.sleep(.8); await s.shot('skeleton-body'); await s.click('#panel [data-a=takeall]'); await asyncio.sleep(.6); await s.shut(); looted = True; continue
      if 'letter from' in line and v['to']: await s.go(v['to']['x'], v['to']['y'], 1.2, 30); await s.interact(); await asyncio.sleep(.8); await s.click('#panel [data-a=takeall]') if await pg.locator('#panel [data-a=takeall]').count() else None; await asyncio.sleep(.8); await s.shut(); await asyncio.sleep(1.2); await s.shot('after-letter'); continue
      ready = [k for k in ('LT1', 'CG1') if await pg.evaluate("k => __SF.gqReady(k)", k)]
      if q['track'] in ready:
        for k in ready: await hale('gqclaim', k)
        continue
      if v['foe'] and v['foe']['d'] < 14: await s.fight('the thief' if 'hief' in line else 'the skeleton', lambda v, l=line: v['line'] != l, 90); await asyncio.sleep(.6); continue
      if v['to']: await s.go(v['to']['x'], v['to']['y'], 3, 200, lambda v: v['foe'] and v['foe']['d'] < 12)
      await asyncio.sleep(.2)
    m.cancel(); q = await S(); ok = (q['CG1'], q['LT1']) == ('done', 'done') and not errs
    s.say('BOTH PAID' if ok else 'NOT DONE', f"{metres:.0f} m, {time.time() - t0:.0f} s, {gold - g0} gold, deaths {s.deaths}", errs[:2]); await b.close(); return ok
if __name__ == '__main__': sys.exit(0 if asyncio.run(main()) else 1)
