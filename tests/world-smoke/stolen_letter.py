# The Stolen Letter (GQD.LT1, docs/design/STOLEN_LETTER.md): the king names it, Hale gives it, one thief stands outside the North Gate with the letter
# and his own small loot, and it ends one of three ways, each paid once. Then the fight itself with keys only, for a mage and a smith.
# usage: python3 tests/world-smoke/stolen_letter.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os, time, math
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:700]), flush=True); fails += 0 if ok else 1
AT_HALE = """() => { const S = __SF, P = S.P; for (const id of ['RM1', 'RM2']) S.gqAll()[id] = { s: 'done', p: [9], at: 1 }; for (const e of [...S.ents]) if (e.kind === 'mon' && e.quest) S.rmEnt(e); P.x = 356; P.y = 955; P.cx.abAud = { n: 1 }; P.cx.track = 'LT1'; }"""
LIB = """const S = __SF, P = S.P, SF = S.SF, cnt = id => SF.count(P.pack, id), npc = n => S.ents.find(e => e.kind === 'npc' && e.name.startsWith(n)), by = n => { const e = npc(n); P.x = e.x; P.y = e.y + 1.3; P.talkTo = e; return e; },
  thief = () => S.ents.filter(e => e.quest === 'letter' && !e.gone && !e.dead), body = () => S.ents.filter(e => e.kind === 'corpse' && !e.gone && /^letter thief/.test(e.name)).pop(), logs = () => S.LOG.slice(-14).map(l => l.t),
  meet = () => { const at = S.TUT_SPOT.letter(); P.x = at.x + 5; P.y = at.y; S.TUT_PRACTICE.letter.next = 0; S.tutTick(); return thief()[0]; }, fell = () => { const m = meet(); S.damageMon(m, 999, 'spell', P); const b = body(); P.x = b.x + .5; P.y = b.y; return b; },
  take = b => { S.closePanel(); P.lootOpen = b; S.ACT.takeall(); }, start = () => { delete S.gqAll().LT1; for (const e of [...S.ents]) if (e.quest === 'letter' || (e.kind === 'corpse')) S.rmEnt(e); by('Sergeant-at-arms Roderic Hale'); S.ACT.gqacc({ q: 'LT1' }); };"""
def page(b, trade):
  pg = b.new_context(viewport={'width': 1280, 'height': 720}).new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e))); pg.goto('file://' + f)
  pg.wait_for_selector('[data-c=new]'); pg.click('[data-c=new]'); pg.wait_for_timeout(300); pg.fill('#ccn', 'Wren'); pg.click('[data-c=next]'); pg.wait_for_timeout(150); pg.click(f'[data-c=tpl][data-t={trade}]'); pg.wait_for_timeout(100)
  for _ in range(2): pg.click('[data-c=next]'); pg.wait_for_timeout(150)
  pg.click('[data-c=go]'); pg.wait_for_function('() => window.__SF && __SF.P && __SF.gqAll().RM1'); pg.wait_for_timeout(500); return pg
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--use-gl=swiftshader'])
  pg = page(b, 'swordsman'); R = lambda js: pg.evaluate('async () => { ' + LIB + js + ' }')
  pg.evaluate(AT_HALE)
  r = R("""P.cx.abAud = { n: 0 }; P.cx.track = null; const k = npc('Lord Scottish'); k.saying = 0; S.abAudience(k); const o = S.questObjective(); return { track: P.cx.track, t: o && o.t, words: S.abKingWords(false, 'LT1')[2] };""")
  check(r['track'] == 'LT1' and 'Hale' in r['t'] and 'if it please you' in r['words'], 'the king tells of the letter and the arrow leads to Hale; nothing is accepted for you', r)
  r = R("""start(); const o = S.questObjective(), p0 = [P.hp]; const m = meet(), n = thief().length; const out = { s: S.gq('LT1').s, n, prot: S.protAt(Math.floor(m.x), Math.floor(m.y)), t: o.t };
    S.addEnt({ kind: 'mon', type: 'hare', name: 'brown hare', x: P.x + 1, y: P.y + 1, hp: 5, max: 5, state: 'idle', home: { x: P.x, y: P.y } }); P.sel = null; P.armed = false; await new Promise(r => setTimeout(r, 500)); S.toggleArm(); out.sel = P.sel && P.sel.name; P.armed = false; P.sel = null; S.drillTalk(); out.say = m.say && m.say.t; m.hp = m.max * .4; S.drillTalk(); out.say2 = m.say && m.say.t; return out;""")
  check(r['s'] == 'active' and r['n'] == 1 and not r['prot'], 'one thief waits off guarded ground once the errand is taken', r)
  check(r['sel'] == 'letter thief', 'Attack goes for the thief, not for the hare standing closer', r)
  check(r['say'] and r['say2'] and r['say'] != r['say2'] and 'Nell' in r['say2'], 'he speaks when you come near and again when he is losing, and names the one who buys', r)
  r = R("""start(); const g0 = cnt('gold'), out = {}; const b = fell(); out.on = b.cont.items.map(i => i.id).sort(); out.step = S.gq('LT1').p[0]; out.o1 = S.questObjective().t; take(b); out.took = [cnt('royal_letter'), cnt('gold') - g0]; out.o2 = S.questObjective().t;
    for (let i = 0; i < 5; i++) { S.TUT_PRACTICE.letter.next = 0; S.tutTick(); } out.again = thief().length; by('Sergeant-at-arms Roderic Hale'); out.here = S.gqHere(P.talkTo).includes('LT1'); S.ACT.gqclaim({ q: 'LT1' }); S.ACT.gqclaim({ q: 'LT1' }); S.gqClaim('LT1', 'keep'); S.gqClaim('LT1', 'sell');
    out.paid = [cnt('gold') - g0, cnt('royal_letter'), S.gq('LT1').s, S.gq('LT1').end || null, cnt('royal_letter_open')]; return out;""")
  check(r['on'] == ['bandage', 'gold', 'leather_leggings', 'royal_letter'] and r['step'] == 1 and 'body' in r['o1'], 'his body holds the letter, a purse, bandages and worn leggings, and the errand line says to take the letter', r)
  check(r['took'] == [1, 18] and 'sell it, or keep it' in r['o2'] and r['again'] == 0, 'then the line names the choice, and he does not come back', r)
  check(r['here'] and r['paid'] == [53, 0, 'done', None, 0], 'returned: Hale pays 35 gold, once, and no other ending pays after it', r)
  r = R("""start(); const b = fell(); take(b); const g0 = cnt('gold'), out = {}; const n = by('Nell Cutter'); out.here = S.gqHere(n).includes('LT1'); S.openPanel('trainer'); out.btn = !!document.querySelector('#panel [data-a=gqsell][data-q=LT1]'); P.x += 9; S.ACT.gqsell({ q: 'LT1' }); out.far = cnt('gold') - g0; by('Nell Cutter'); S.ACT.gqsell({ q: 'LT1' }); S.ACT.gqsell({ q: 'LT1' });
    out.paid = [cnt('gold') - g0, cnt('royal_letter'), S.gq('LT1').end]; by('Sergeant-at-arms Roderic Hale'); out.hale = S.gqBlock('LT1').includes('No letter?'); out.king = S.abLetterWords()[0]; return out;""")
  check(r['here'] and r['btn'] and r['far'] == 0 and r['paid'] == [50, 0, 'sell'], 'sold: Nell Cutter pays 50 gold once, only beside her', r)
  check(r['hale'] and 'Vespar' in r['king'], 'Hale and the king both have words for it afterwards', r)
  r = R("""start(); const b = fell(); take(b); const g0 = cnt('gold'), out = {}; S.ACT.gqkeep({ q: 'LT1' }); out.first = [S.gq('LT1').s, cnt('royal_letter')]; S.ACT.gqkeep({ q: 'LT1' }); out.kept = [S.gq('LT1').s, S.gq('LT1').end, cnt('royal_letter'), cnt('royal_letter_open'), cnt('gold') - g0]; S.ACT.gqkeep({ q: 'LT1' }); out.once = cnt('royal_letter_open');
    out.text = SF.ITEMS.royal_letter_open.flavor.includes('The bell rang again'); out.price = [SF.PRICES.royal_letter_open || 0, !!SF.ITEMS.royal_letter_open.nosell]; return out;""")
  check(r['first'] == ['active', 1] and r['kept'] == ['done', 'keep', 0, 1, 0] and r['once'] == 1 and r['text'] and r['price'] == [0, True], 'kept: asked once, then the seal breaks, the letter can be read, and no shop buys it', r)
  r = R("""P.pack.items = P.pack.items.filter(i => i.id !== 'royal_letter_open'); start(); const b = fell(), out = {}; by('Sergeant-at-arms Roderic Hale'); S.ACT.gqmore({ q: 'LT1' }); S.ACT.gqmore({ q: 'LT1' }); out.more = cnt('royal_letter'); P.x = b.x + .5; P.y = b.y; take(b); out.two = [cnt('royal_letter'), b.cont.items.map(i => i.id)]; by('Sergeant-at-arms Roderic Hale'); S.ACT.gqclaim({ q: 'LT1' }); P.x = b.x + .5; P.y = b.y; take(b); out.after = cnt('royal_letter');
    delete S.gqAll().LT1; const x = SF.newContainer('corpse'); out.hold = S.questHold(SF.newItem('royal_letter', 1)); return out;""")
  check(r['more'] == 1 and r['two'] == [1, ['royal_letter']] and r['after'] == 0 and r['hold'], 'a lost letter comes from Hale, one at a time, and a spare is no use to anyone', r)
  check(not pg.errs, 'no page errors', pg.errs); pg.context.close()
  # the fight as a newcomer has it: beside Hale nothing is set after this point, keys only
  for trade in ['mage', 'blacksmith']:
    pg = page(b, trade); pg.evaluate(AT_HALE); pg.evaluate("() => { const S = __SF, at = S.TUT_SPOT.letter(); S.gqAll().LT1 = { s: 'active', p: [], at: 1 }; S.P.x = at.x + 9; S.P.y = at.y + 4; }"); down = set(); t = time.time(); aid = 0; low = 999
    def hold(want):
      for k in down - want: pg.keyboard.up(k)
      for k in want - down: pg.keyboard.down(k)
      down.clear(); down.update(want)
    while time.time() - t < 80:
      s = pg.evaluate("""() => { const S = __SF, P = S.P, m = S.ents.find(e => e.quest === 'letter' && !e.gone && !e.dead); return { hp: P.hp, max: P.maxHp || S.SF.maxHp(P), dead: !!P.ghost, armed: !!P.armed, sel: P.sel === m && !!m, done: (S.gq('LT1').p[0] || 0) > 0, x: P.x, y: P.y, m: m && { x: m.x, y: m.y, d: Math.hypot(m.x - P.x, m.y - P.y) } }; }"""); low = min(low, s['hp'])
      if s['done'] or s['dead']: break
      if s['hp'] < s['max'] * .5 and time.time() - aid > 12: aid = time.time(); pg.keyboard.press('f'); pg.wait_for_timeout(200)
      m = s['m']; want = set()
      if trade == 'mage' and m and m['d'] < 9:
        hold(set()); pg.keyboard.press('q') if not s['sel'] else None; pg.keyboard.press('3'); pg.wait_for_timeout(350); continue
      if trade != 'mage' and m and not s['armed']: hold(set()); pg.keyboard.press('Space'); pg.wait_for_timeout(200); continue
      if m and m['d'] > 1.4:
        r, d = (m['x'] - s['x']) - (m['y'] - s['y']), (m['x'] - s['x']) + (m['y'] - s['y']); n = math.hypot(r, d) or 1
        if abs(r) / n > .38: want.add('d' if r > 0 else 'a')
        if abs(d) / n > .38: want.add('s' if d > 0 else 'w')
      hold(want); pg.wait_for_timeout(70)
    hold(set()); check(s['done'] and not s['dead'], f"{trade}: the thief goes down with keys alone ({time.time() - t:.0f} s, lowest {low:.0f} of {s['max']:.0f} hit points)", s); pg.context.close()
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
