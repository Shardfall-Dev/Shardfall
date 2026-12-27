# The journal's Deeds page (src/deeds-ui.js, docs/design/DEEDS.md) offline: counting from the game's own events, a deed announced once,
# a title worn from the page, an old save given what it already shows, and the page fits a phone.
# usage: python3 tests/world-smoke/deeds.py Shardfall_v0.342.html [/path/to/chrome]   (also run by world-smoke/run.py). SHOTS=dir keeps pictures
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = os.environ.get('SHOTS')
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:1200])); fails += 0 if ok else 1

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  for name, view in (('desk', dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=2)), ('phone', dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)), ('side', dict(viewport={'width': 844, 'height': 390}, device_scale_factor=2, is_mobile=True, has_touch=True))):
    pg = b.new_page(**view); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); J = lambda s, *a: pg.evaluate(s, *a)
    pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off'); pg.wait_for_timeout(400); J("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
    if pg.locator('#rot [data-a=rotok]').is_visible(): pg.click('#rot [data-a=rotok]')   # a phone held upright is asked to turn once
    J("""() => { const S = __SF; window.__T = { said: re => S.LOG.filter(l => re.test(l.t)).length, kill(type, src) { const m = S.spawnMon(type); S.killMon(m, src === undefined ? S.P : src, null); return m; } }; S.update(.05); }""")
    if name == 'desk':
      r = J("""() => { const S = __SF, P = S.P, d = () => P.cx.deeds; const out = { fresh: JSON.stringify(d()) };
        __T.kill('hare'); out.one = d().m.slain; out.said = __T.said(/^Deed done: First of Many/); __T.kill('hare'); out.again = __T.said(/^Deed done: First of Many/);
        __T.kill('skeleton', null); out.notMine = d().m.slain; const q = S.spawnMon('rat'); q.quest = 'x'; S.killMon(q, P, null); out.drill = d().m.slain;
        __T.kill('false_king'); out.liar = !!d().d.liar; out.titleSaid = __T.said(/Crowncracker/); out.unasked = SF.CREATION.title(P);
        S.questEvent({ type: 'make', out: 'dagger', qty: 1, exceptional: true }); S.questEvent({ type: 'harvest', skill: 'fishing', mat: null, qty: 1 }); out.m = d().m; return out; }""")
      check(r['fresh'] == '{"m":{},"d":{}}' and r['one'] == 1 and r['said'] == 1 and r['again'] == 1, 'a new character starts with none; the first kill is a deed, told once', r)
      check(r['notMine'] == 2 and r['drill'] == 2, "somebody else's kill and a drill's creature do not count", r)
      check(r['liar'] and r['titleSaid'] == 1 and 'Crowncracker' not in r['unasked'], 'a title is earned, and never put on unasked', r)
      check(r['m'].get('make') == 1 and r['m'].get('fine') == 1 and r['m'].get('fish') == 1, 'crafts and catches count through the quest events', r['m'])
      r = J("""() => { const S = __SF, P = S.P; P.cx.deeds = { m: {}, d: {} }; S.update(.05); P.cx.abAud = { n: 1 }; for (let i = 0; i < 130; i++) S.update(.05); const at = P.cx.deeds.d.court; delete P.cx.abAud; return { at, said: __T.said(/^Deed done: Before the Throne/), old: __T.said(/^Your journal keeps/) }; }""")
      check(r['at'] > 1 and r['said'] == 1 and r['old'] == 0, "a new character's first deed is a deed done now, not one from before", r)
      # poison is its owner's: a creature another creature poisoned is no kill of yours, however far off it dies (2026-12-27)
      r = J("""() => { const S = __SF, P = S.P, slain = () => P.cx.deeds.m.slain || 0, die = by => { const m = S.spawnMon('rat'), was = slain(); m.hp = 1; m.poison = { tier: 1, ticks: 3, next: 0 }; m.poisonBy = by; for (let i = 0; i < 40 && !m.dead; i++) S.update(.05); return [!!m.dead, slain() - was]; };
        const theirs = die(S.spawnMon('skeleton')), mine = die(P); return { theirs, mine }; }""")
      check(r['theirs'] == [True, 0] and r['mine'] == [True, 1], "a death by another creature's poison is not your kill, by yours it is", r)
      # an old save (no deeds) with skills and work behind it
      r = J("""() => { const S = __SF, P = S.P, k = Object.keys(P.skills)[0], was = P.skills[k].v; delete P.cx.deeds; P.skills[k].v = 820; S.gqAll().BW1 = { s: 'done', p: [] };
        for (let i = 0; i < 130; i++) S.update(.05); const d = P.cx.deeds; P.skills[k].v = was; return { d, told: __T.said(/^Your journal keeps your deeds now\\. 2 are/), loud: __T.said(/Well Practised/) }; }""")
      check(r['d']['d'] == {'skill60': 1, 'skill80': 1} and r['told'] == 1 and r['loud'] == 0, 'an old character is given what it already shows, in one quiet line', r)
      r = J("() => { const P = __SF.P; P.cx.deeds = { m: { slain: 1e9, bad: 4 }, d: { liar: 'x' }, w: 'liar' }; __SF.update(.05); return P.cx.deeds; }")
      check(r['m'] == {'slain': 1000} and 'liar' not in r['d'] and 'w' not in r, 'a damaged state is cleaned', r)
    # the page, with a life behind it
    J("""() => { const S = __SF, P = S.P; P.cx.deeds = { m: { slain: 86, undead: 41, make: 212, fine: 11, ore: 340, bind: 30, cast: 1, 'b:bellkeeper': 1, 'b:false_king': 1, 'b:np_brask': 1, 'b:np_coil': 1 },
      d: { slay1: 1798000000, bind1: 1798000000, cast1: 1798000000, make1: 1798000000, bell: 1798100000, liar: 1798200000, named1: 1798300000, fine1: 1 } }; S.update(.05); S.openPanel('journal', 'deeds'); }""")
    pg.wait_for_timeout(200)
    r = J("""() => { const e = document.querySelector('#panel'), pb = e.querySelector('.pb'), b = e.getBoundingClientRect(); return { t: pb.innerText, wide: pb.scrollWidth - pb.clientWidth, in: b.left >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1,
      small: [...e.querySelectorAll('.dw-l .btn, .tabs .btn')].filter(x => x.getBoundingClientRect().height < 28).length, folds: e.querySelectorAll('.jfold').length, now: !!e.querySelector('.jnow') }; }""")
    check('Within reach' in r['t'] and '86 of 100' in r['t'] and r['folds'] == 6 and not r['now'], f'{name}: the page shows what is near, then six groups', r)
    check(r['wide'] <= 0 and r['in'] and not r['small'], f'{name}: it fits, and its buttons can be pressed', r)
    if shots: pg.screenshot(path=os.path.join(shots, f'deeds_{name}.png'))
    pg.click('#panel [data-a=dwear][data-t=bell]'); r = J("() => [SF.CREATION.title(__SF.P), document.querySelector('#panel .dw-t').textContent, document.querySelector('#panel [data-t=bell]').getAttribute('aria-pressed')]")
    check(r[0].startswith('Bellbreaker, ') and 'Bellbreaker' in r[1] and r[2] == 'true', f'{name}: pressing a title wears it', r)
    pg.click('#panel [data-a=jfold][data-k=deeds_named]'); r = J("() => { const x = document.querySelector('#panel [data-k=deeds_named] + .jfb'); return { open: !x.hidden, t: x.innerText }; }")
    check(r['open'] and 'Defeated: Brask Sixfinger, The Reed Coil.' in r['t'] and 'Halvard' not in r['t'], f'{name}: names met are listed, the rest are not given away', r)
    if shots:
      J("() => { const a = document.querySelector('#panel [data-k=deeds_deep]'); if (a) a.click(); const q = document.querySelector('#panel [data-k=deeds_deep]'), pb = document.querySelector('#panel .pb'); pb.scrollTop += q.getBoundingClientRect().top - pb.getBoundingClientRect().top - 8; }"); pg.screenshot(path=os.path.join(shots, f'deeds_{name}_2.png'))
    pg.click('#panel [data-a=close]'); check(not errs, f'{name}: no page errors', errs[:5]); pg.close()
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
