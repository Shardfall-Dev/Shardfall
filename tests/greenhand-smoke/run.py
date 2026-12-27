# The Greenhand standing in the real game (Playwright + Chrome), offline (owner decision 2026-12-06, docs/design/GREENHAND.md):
#   python3 tests/greenhand-smoke/run.py Shardfall_vX.html [/path/to/chrome]
# A new character is a Greenhand: a green name, a hostile creature beside it holds back (and says so) until struck, death keeps
# the belongings and carries the ghost to a healer or shrine, another's kill waits two minutes, no stealing, no attacking the
# innocent; renouncing takes the line said twice; the time runs out; the standing survives a reload, and an old save is a veteran.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:700]))
  if not c: fails.append(msg)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Fern', 'template': 'warrior', 'greenhand': True}); pg.wait_for_timeout(1500)
  ev = lambda body: pg.evaluate('() => { const S = __SF, G = __GH, P = __SF.P, out = {}; const logs = () => S.LOG.slice(-8).map(l => l.t).join(" | "); ' + body + '; return out; }')
  WILD = """let best = null; for (let rr = 30; rr < 200 && !best; rr += 3) for (let a = 0; a < 24 && !best; a++) { const x = Math.floor(P.x + Math.cos(a * Math.PI / 12) * rr) + .5, y = Math.floor(P.y + Math.sin(a * Math.PI / 12) * rr) + .5; if (!S.protAt(x, y) && S.canStand(P, x, y) && S.canStand(P, x + 2, y)) best = [x, y]; }
    P.x = best[0]; P.y = best[1]; S.ents.filter(e => e.kind === 'mon' && Math.hypot(e.x - P.x, e.y - P.y) < 30).forEach(e => S.rmEnt(e));"""

  r = ev("out.gh = P.greenhand; out.active = G.ghActive(); out.color = getComputedStyle(document.querySelector('#pname')).color; out.name = document.querySelector('#pname').textContent; out.log = logs()")
  check(r['active'] and r['gh']['s'] < 60 and r['gh']['end'] is None, 'a new character is a Greenhand', r)
  check('Greenhand' in r['name'] and r['color'] == 'rgb(63, 212, 106)', 'its name reads Greenhand, in green', r)
  check('5 hours of play' in r['log'], 'the welcome tells the player what it means', r)
  r = ev("out.rel = S.NPL.relation({ self: true, kind: 'player', noto: 'innocent', greenhand: true })")
  check(r['rel']['rel'] == 'greenhand' and r['rel']['tag'] == '(Greenhand)', 'the overhead name is green with the (Greenhand) tag', r)

  # creatures hold back until struck
  r = ev(WILD + """const m = S.spawnMon('orc', 1.6, 0); m.hp = m.max = 500; window.__orc = m; out.enemy = !!S.ecoEnemy(m, P); out.sees = S.ecoSeesPlayer(m); out.log = logs();
    const hp0 = P.hp; for (let i = 0; i < 80; i++) S.update(.05); out.hit = P.hp < hp0; out.target = m.target === P;""")
  check(r['enemy'] and not r['sees'], 'a hostile orc beside a Greenhand does not go for it', r)
  check(not r['hit'] and not r['target'], 'and four seconds later it has not struck', r)
  check('leaves a Greenhand be' in r['log'], 'the journal says the orc held back', r)
  r = ev("const m = window.__orc; S.damageMon(m, 1, 'phys', P); out.sees = S.ecoSeesPlayer(m); out.target = m.target === P")
  check(r['sees'] and r['target'], 'struck first, it fights back (self-defence)', r)
  ev("S.rmEnt(window.__orc)")

  # death keeps the belongings; the ghost goes to a healer or shrine
  r = ev(WILD + """const gold0 = P.pack.items.filter(i => i.id === 'gold').reduce((a, i) => a + i.qty, 0); const n0 = P.pack.items.length + Object.values(P.equip).filter(Boolean).length; const c0 = S.ents.filter(e => e.mine && e.kind === 'corpse').length;
    const x0 = P.x, y0 = P.y; S.playerDies(null); out.ghost = P.ghost; out.corpses = S.ents.filter(e => e.mine && e.kind === 'corpse').length - c0; out.kept = P.pack.items.length + Object.values(P.equip).filter(Boolean).length === n0;
    out.gold = P.pack.items.filter(i => i.id === 'gold').reduce((a, i) => a + i.qty, 0) === gold0; out.moved = Math.hypot(P.x - x0, P.y - y0);
    out.nearRes = S.SHRINES.some(s => Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y) < 3) || S.ents.some(e => e.kind === 'npc' && e.role === 'healer' && Math.hypot(e.x - P.x, e.y - P.y) < 3); out.log = logs();""")
  check(r['ghost'] and r['corpses'] == 0 and r['kept'] and r['gold'], 'a Greenhand dies and keeps every belonging (no body to loot)', r)
  check(r['nearRes'] and 'carried to the nearest healer' in r['log'], 'the ghost is carried to the nearest healer or shrine', r)
  ev("P.ghostAt = S.GT - 20; S.resurrect()")

  # another's kill waits two minutes; nobody steals, nobody attacks the innocent
  r = ev(WILD + """const c = S.addEnt({ kind: 'corpse', mon: 'orc', name: 'orc remains', x: P.x + 1, y: P.y, cont: S.SF.newContainer('corpse'), expires: S.GT + 240, t0: S.GT, killKind: 'npc', byP: false });
    c.cont.items.push(S.SF.newItem('gold', 9)); out.early = G.ghLootRefusal(c); c.t0 = S.GT - 121; out.late = G.ghLootRefusal(c);
    const mine = S.addEnt({ kind: 'corpse', mon: 'orc', name: 'orc remains', x: P.x + 1, y: P.y + 1, cont: S.SF.newContainer('corpse'), expires: S.GT + 240, t0: S.GT, killKind: undefined, byP: true }); out.mine = G.ghLootRefusal(mine);
    S.rmEnt(c); S.rmEnt(mine);""")
  check('two minutes' in r['early'] and r['late'] == '' and r['mine'] == '', 'another\'s kill waits two minutes; your own is yours at once', r)
  r = ev("""const n = S.ents.find(e => e.kind === 'npc' && S.notoOf(e) === 'innocent' && S.npcCombatant(e)); out.has = !!n; if (n) { out.arm = S.armOn(n); out.why = G.ghHarmRefusal(n); } out.log = logs();""")
  check(r['has'] and r['arm'] is False and 'may not attack the innocent' in r['why'], 'a Greenhand may not attack an innocent person', r)

  # save, reload: still a Greenhand with the time played
  r = ev("P.greenhand.s = 3600; S.save(); out.s = P.greenhand.s")
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1500)
  r = ev("out.gh = __SF.P.greenhand; out.active = G.ghActive()")
  check(r['active'] and 3600 <= r['gh']['s'] < 3700, 'the standing and its time survive a reload', r)

  # owner 2026-12-17: no help for a grey or red; the refusal is the prompt to revoke
  r = ev("out.red = G.ghAidRefusal({ kind: 'npc', role: 'outlaw', x: P.x + 1, y: P.y, name: 'Outlaw' }); out.self = G.ghAidRefusal(P)")
  check('I WANT TO REVOKE MY GREENHAND STATUS' in (r['red'] or '') and not r['self'], 'a Greenhand may not help a murderer, and is told how to revoke', r)
  r = ev("S.chatSay('I renounce my Greenhand standing'); out.old = G.ghActive()")
  check(r['old'], 'the old renouncing line does nothing any more', r)

  # revoking: the owner's line twice
  r = ev("S.chatSay('I WANT TO REVOKE MY GREENHAND STATUS'); out.after1 = G.ghActive(); out.log1 = logs(); S.chatSay('i want to revoke my greenhand status'); out.after2 = G.ghActive(); out.end = P.greenhand.end; out.log2 = logs(); out.name = document.querySelector('#pname').textContent")
  check(r['after1'] and 'once more' in r['log1'], 'the first renouncing line only asks again', r)
  check(not r['after2'] and r['end'] == 'renounced' and 'revoked' in r['log2'], 'the second ends the standing for good', r)
  r = ev(WILD + """const m = S.spawnMon('orc', 1.6, 0); m.hp = m.max = 500; out.sees = S.ecoSeesPlayer(m); S.rmEnt(m);""")
  check(r['sees'], 'a renounced Greenhand is fair game for the orc', r)

  # the time runs out
  r = ev("P.greenhand = { s: 18000 - 1, end: null }; G.ghTick(2); out.gh = P.greenhand; out.log = logs()")
  check(r['gh']['end'] == 'time' and 'time as a Greenhand is over' in r['log'], 'five hours of play end it, and the player is told', r)

  # an old save (from before the rule) is a veteran
  r = ev("const d = S.saveData(); delete d.char.greenhand; localStorage.setItem('shardfall.save.v1', JSON.stringify(d)); out.ok = true")
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1500)
  r = ev("out.gh = __SF.P.greenhand; out.active = G.ghActive()")
  check(not r['active'] and r['gh']['end'] == 'veteran', 'a save from before the rule loads as a veteran', r)

  # a test character from __CC.quick without the flag is a veteran (the other suites are unchanged)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(1200)
  r = ev("out.active = G.ghActive()")
  check(not r['active'], 'a test character is a veteran unless it asks to be a Greenhand', r)
  check(not errs, 'no page errors', errs)
  b.close()
print(('%d FAILED' % len(fails)) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
