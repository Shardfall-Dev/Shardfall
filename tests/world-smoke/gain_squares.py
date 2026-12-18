# 8x8 gain squares and the keen hour in the built game, offline (owner 2026-12-18, docs/design/GAIN_SQUARES.md): a skill over 10.0
# gains at most three times in one 8 m square in five minutes, the player is told once, a step into the next square teaches again,
# weapon skills are free; the keen hour begins with the day's first play, triples the gain chance, ends after an hour of play and is
# kept beside the save (localStorage 'shardfall.keenhour'), never in it; a new day brings it back.
# usage: python3 tests/world-smoke/gain_squares.py Shardfall_v0.325.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.325.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:1500])); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f + '?tiers=off'); pg.wait_for_selector('[data-c=new]')
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman'}); pg.wait_for_timeout(300)
  r = pg.evaluate("""() => { const S = __SF, SF = S.SF, P = S.P, SK = SF.SK, logs = () => S.LOG.map(l => l.t || l.text || l.m || String(l));
    S.keenTick(1); const began = S.keenOn(), beganLine = logs().filter(t => t === SK.POWER_LINES.begins).length, stored = JSON.parse(localStorage.getItem('shardfall.keenhour') || 'null');
    const save = JSON.stringify(S.saveData ? S.saveData() : {}), inSave = save.includes('keenhour') || save.includes('"used"');
    P.skills.hiding.v = 400; P.skills.swordsmanship.v = 400; P.x = Math.floor(P.x / 8) * 8 + 2.5; P.y = Math.floor(P.y / 8) * 8 + 2.5;
    const pw = S.skillUse('hiding', .5, true, { rng: () => .99, at: { x: -100, y: -100, sect: 0 } }), pwWant = SK.powerGc(SK.gainChance(pw.value ? pw.value - 1 : 400, .5, true), true);
    const g = () => { const r = S.skillUse('hiding', .5, true, { rng: () => 0 }); return r.gained; };
    const same = [g(), g(), g(), g(), g()], told = logs().filter(t => /learned all you can of Hiding/.test(t)).length;
    const sw = [0, 1, 2, 3, 4].map(() => S.skillUse('swordsmanship', .5, true, { rng: () => 0 }).gained);
    P.x += 8; const moved = g();
    S.KEEN.st.used = 3599; S.keenTick(2); const ended = !S.keenOn(), endLine = logs().some(t => t === SK.POWER_LINES.ends);
    const hv = P.skills.hiding.v, after = S.skillUse('hiding', .5, true, { rng: () => .99, at: { x: -200, y: -200, sect: 0 } }), afterWant = SK.gainChance(hv, .5, true);
    S.KEEN.name = null; S.keenTick(0); const reloaded = !S.keenOn() && S.KEEN.st.used >= 3600;
    S.KEEN.today = () => '2099-1-1'; S.keenTick(1); const tomorrow = S.keenOn();
    return { began, beganLine, stored, inSave, pwGc: pw.gc, pwWant, pwPower: !!pw.power, afterGc: after.gc, afterWant, afterPower: !!after.power,
      same, told, sw, moved, ended, endLine, reloaded, tomorrow }; }""")
  check(r['began'] and r['beganLine'] == 1, "the day's first play begins the keen hour, said once", r)
  check(r['stored'] and r['stored']['name'] == 'Tess' and isinstance(r['stored']['used'], int), "its clock is kept beside the save", r['stored'])
  check(not r['inSave'], "and not in the save (old saves load as they are)", r)
  check(r['pwPower'] and not r['afterPower'] and abs(r['pwGc'] - r['pwWant']) < 1e-9 and abs(r['afterGc'] - r['afterWant']) < 1e-9 and r['pwGc'] > r['afterGc'], "inside it the gain chance is tripled; after it, the usual chance", r)
  check(r['same'] == [True, True, True, False, False], "one 8 m square teaches Hiding three times, then holds", r['same'])
  check(r['told'] == 1, "the player is told once, not every try", r)
  check(all(r['sw']), "a weapon skill trains where it fights", r['sw'])
  check(r['moved'], "a step into the next square teaches again", r)
  check(r['ended'] and r['endLine'], "an hour of play ends it, and says so", r)
  check(r['reloaded'], "loaded back the same day, it stays spent", r)
  check(r['tomorrow'], "a new day brings it back", r)
  check(not errs, 'no page errors', errs)
  b.close()
print('FAILED %d' % fails if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
