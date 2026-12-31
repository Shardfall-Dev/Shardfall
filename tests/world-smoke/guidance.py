# The newcomer's line of help tells the truth (src/newtips.js, docs/design/NEWCOMER_TIPS.md; QA v0.356, docs/audits/2026-12-27-v0356-gameplay-edge-cases.md):
# what it names is pressed here, on a keyboard, on the Legacy and the Layered controller in each of its sets, and must do what the line said, with a hare standing
# nearer than the thief. With no mana or no reagents it never says the spell is ready; a control nothing does is said to be missing, never a blank.
# Then what belongs to an errand: the bank, a save with two letters, the right body, and an opening reward that comes as soon as there is room.
# usage: python3 tests/world-smoke/guidance.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os, re
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:700]), flush=True); fails += 0 if ok else 1
PAD = """() => { const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad, null, null, null] }); }"""
# a quiet field outside the North Gate: the thief, tied down, and a hare nearer than he is
FIELD = """trade => { const S = __SF, P = S.P, SF = S.SF; for (const id of ['RM1', 'RM2']) S.gqAll()[id] = { s: 'done', p: [9], at: 1 }; S.gqAll().LT1 = { s: 'active', p: [], at: 1 }; P.cx.track = 'LT1'; P.cx.abAud = { n: 1 };
  const at = S.TUT_SPOT.letter(); P.x = at.x + 6; P.y = at.y; for (const e of [...S.ents]) if (e.kind === 'mon') S.rmEnt(e); S.TUT_PRACTICE.letter.next = 0; S.tutTick(); const m = S.ents.find(e => e.quest === 'letter');
  m.hp = m.max = 900; m.speed = 0; m.soft = [0, 0]; m.x = P.x - 4; m.y = P.y; m.home = { x: m.x, y: m.y };
  const h = S.addEnt({ kind: 'mon', type: 'hare', name: 'brown hare', x: P.x + 1.5, y: P.y, hp: 900, max: 900, speed: 0, state: 'idle', home: { x: P.x, y: P.y } }); window.__m = m; window.__h = h; S.closePanel(); }"""
CALM = """() => { const S = __SF, P = S.P; P.held = null; P.prep = null; P.sel = null; P.armed = false; P.armT = null; P.mana = 60; P.hp = S.SF.maxHp(P); P.castCd = 0; __m.hp = __h.hp = 900; __m.target = null; __m.state = 'idle';
  for (const e of S.ents) if (e.kind === 'mon' && e !== __m && e !== __h && !e.gone && Math.hypot(e.x - P.x, e.y - P.y) < 30) S.rmEnt(e); __h.x = P.x + 1.5; __h.y = P.y; __m.x = P.x - 4; __m.y = P.y; }"""
tip = "() => __SF.newTip()"
def settle(pg, words):   # the line is worked out a few times a second: wait until it starts so (the check that follows says what came instead)
  try: pg.wait_for_function("w => __SF.newTip().startsWith(w)", arg=words, timeout=8000)
  except Exception: pass
def start(b, trade, pad=False, view=None, touch=False):
  ctx = b.new_context(viewport=view or {'width': 1280, 'height': 800}, **({'is_mobile': True, 'has_touch': True} if touch else {})); pg = ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
  if pad: pg.add_init_script('(' + PAD + ')()')
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate("o => __CC.quick(o)", {'name': 'Guide', 'template': trade, 'town': 'abeerdoom', 'greenhand': True}); pg.wait_for_timeout(700); pg.evaluate(FIELD, trade); pg.wait_for_timeout(300); return pg
BTN = {'A': 0, 'B': 1, 'X': 2, 'Y': 3, 'LB': 4, 'RB': 5, 'LT': 6, 'RT': 7, 'View': 8, 'Menu': 9, 'D-pad up': 12, 'D-pad down': 13, 'D-pad left': 14, 'D-pad right': 15}
def padpress(pg, name):   # "LT+RT+D-pad up", "RB", "LB+RB+B": the held ones first, then the last
  parts = re.findall(r'D-pad \w+|LB|RB|LT|RT|View|Menu|[ABXY]', name); assert parts and all(x in BTN for x in parts), name
  def put(x, d): pg.evaluate("([i, d]) => { const b = __pad.buttons[i]; b.pressed = !!d; b.value = d; }", [BTN[x], d]); pg.wait_for_timeout(70)
  for x in parts: put(x, 1)
  for x in reversed(parts): put(x, 0)
def keypress(pg, name):
  for k in name.split('+')[:-1]: pg.keyboard.down({'Ctrl': 'Control'}.get(k, k))
  k = name.split('+')[-1]; pg.keyboard.press({'Space': ' '}.get(k, k.lower() if len(k) == 1 else k))
  for k in name.split('+')[:-1]: pg.keyboard.up({'Ctrl': 'Control'}.get(k, k))
def follow(pg, how, press):   # do what the line says until a spell leaves the hand at the thief
  pg.evaluate(CALM); pg.wait_for_timeout(300); t = pg.evaluate(tip); m = re.match(r'Press (.+?) to pick one, then (.+?) for (.+?), and (.+?) to throw it\.', t)
  if not m: return check(False, f'{how}: the line names three presses', t)
  pick, cast, spell, throw = m.groups(); throw = cast if throw.endswith(' again') else throw
  press(pg, pick); pg.wait_for_timeout(150); sel = pg.evaluate("() => (__SF.P.sel || {}).name"); t2 = pg.evaluate(tip)
  press(pg, cast); pg.wait_for_timeout(150); prep = pg.evaluate("() => { const h = __SF.P.prep || __SF.P.held; return h && h.sp && h.sp.n; }")
  
  for _ in range(5):   # a young mage fizzles: cast again, as the player would
    try: pg.wait_for_function("() => __SF.P.held || (!__SF.P.prep && 1)", timeout=8000)
    except Exception: break
    if pg.evaluate("() => !!__SF.P.held"): break
    pg.wait_for_timeout(1200); press(pg, cast); pg.wait_for_timeout(200)
  if not pg.evaluate("() => !!__SF.P.held"): return check(False, f'{how}: {spell} is prepared by {cast}', [t, t2, pg.evaluate("() => [__SF.P.mana, __SF.LOG.slice(-6).map(l => l.t), __SF.INPUT.trace.slice(-6)]")])
  t3 = pg.evaluate(tip); mana = pg.evaluate("() => __SF.P.mana"); press(pg, throw); pg.wait_for_timeout(700)
  r = {'line': t, 'sel': sel, 'then': t2, 'prep': prep, 'held': t3, 'after': pg.evaluate("() => ({ held: !!__SF.P.held, hare: __h.hp })")}
  check(sel == 'letter thief' and t2.startswith('The letter thief is picked. Press ' + cast) and prep == spell and ('at the letter thief' in t3) and not r['after']['held'] and r['after']['hare'] == 900, f'{how}: "{t}" pressed as said throws {spell} at the thief', r)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--use-gl=swiftshader'])
  pg = start(b, 'mage'); R = lambda js: pg.evaluate('() => { const S = __SF, P = S.P, SF = S.SF; ' + js + ' }')
  # QA356-07: the first press goes to the errand's thief, the next ones walk the list; what means you harm and is nearer keeps its place
  pg.evaluate(CALM); seq = []
  for _ in range(4): pg.keyboard.press('q'); pg.wait_for_timeout(60); seq.append(pg.evaluate("() => (__SF.P.sel || {}).name"))
  check(seq == ['letter thief', 'brown hare', 'letter thief', 'brown hare'] or seq == ['letter thief', 'brown hare'] * 2, 'Next hostile: the errand’s thief first, the nearer hare after him, and round again', seq)
  pg.evaluate(CALM); r = R("P.sel = null; S.TG.cyc = null; const w = S.addEnt({ kind: 'mon', type: 'dire_wolf', name: 'dire wolf', x: P.x, y: P.y + 1.2, hp: 50, max: 50, speed: 0, state: 'idle', home: { x: P.x, y: P.y } }); S.inputRun('act:cycle'); const n = P.sel && P.sel.name, L = S.tgtCandidates('hostile').map(e => [e.name, S.dist(e, P)]); S.rmEnt(w); P.sel = null; return n === 'dire wolf' ? n : [n, L];")
  check(r == 'dire wolf', 'a wolf at your side comes before the errand', r)
  r = R("P.sel = null; const m2 = S.addEnt({ kind: 'mon', type: 'footpad', quest: 'letter', name: 'letter thief', x: __m.x - 1, y: __m.y, hp: 50, max: 50, speed: 0, state: 'idle', home: { x: P.x, y: P.y } }); const out = []; for (let i = 0; i < 3; i++) { S.inputRun('act:cycle'); out.push(P.sel === __m ? 1 : P.sel === m2 ? 2 : 0); } S.rmEnt(m2); P.sel = null; return out;")
  check(r[0] == 1 and 2 in r, 'two thieves: the nearer first, and the other can still be reached', r)
  # keyboard, as it comes and rebound
  follow(pg, 'keyboard', keypress)
  R("S.kbAssign('act:cycle', 'z', true); S.kbAssign('slot:' + (S.tipSpell().i + 1), 'x', true);"); follow(pg, 'keyboard, rebound', keypress)
  R("S.kbAssign('act:cycle', null); S.kbAssign('act:cycle', null, false, 1);"); pg.evaluate(CALM); t = pg.evaluate(tip)
  check('has no key now' in t and 'Options, Controls' in t and 'Press  ' not in t and 'null' not in t, 'a cleared key is said to be missing, with where to give one', t)
  R("S.kbAssign('act:cycle', 'q', true); S.kbAssign('act:arm', null);"); t = R("P.mana = 0; return S.newTip();"); check('no key now' in t and 'Press ' not in t, 'an attack without a key: said, not left blank', t); r = R("delete S.kbLoad()['act:arm']; return S.kbKeyOf('act:arm', ' ');"); check(r == ' ', '  and it is back', r)
  # an archer shoots: never told to stay beside the foe
  r = R("const e0 = P.equip.weapon, a = SF.newItem('arrow', 9), out = []; P.equip.weapon = SF.newItem('shortbow', 1); P.pack.items.push(a); P.skills.magery.v = 0; P.sel = __m; P.armed = false; out.push(S.newTip()); P.armed = true; P.armT = __m; out.push(S.newTip()); __m.x = P.x - 11; out.push(S.newTip()); P.pack.items = P.pack.items.filter(i => i !== a); __m.x = P.x - 4; out.push(S.newTip()); P.equip.weapon = e0; P.armed = false; P.armT = null; P.sel = null; P.skills.magery.v = 500; return out;")
  check('stand still' in r[0] and r[1] == 'You shoot by yourself. Stand still.' and r[2] == 'Attack is on. Walk nearer.' and 'no arrows left' in r[3], 'an archer’s line: shoot and stand still, walk nearer, or no arrows', r)
  # ... and a sword reaches 1.5 m: at 1.6 the line said "Stay beside it", and neither struck the other for a minute and a half
  r = R("const e0 = P.equip.weapon, x0 = __m.x, y0 = __m.y, out = []; P.equip.weapon = SF.newItem('sword', 1); P.sel = P.armT = __m; P.armed = true; const reach = S.W.reach; for (const d of [reach + .1, reach - .1]) { __m.x = P.x - d; __m.y = P.y; out.push(S.newTip()); } P.equip.weapon = e0; P.armed = false; P.armT = null; __m.x = x0; __m.y = y0; return out;")
  check(r == ['Attack is on. Walk up to it.', 'You strike by yourself. Stay beside it.'], 'a step out of the sword’s reach the line says walk up; inside it, stay', r)
  # QA356-01: what cannot be cast is never called ready
  pg.evaluate(CALM); r = R("""const out = {}, s0 = S.tipSpell(); out.full = [s0.ready, s0.n]; P.mana = 0; out.dry = S.newTip(); out.dryReady = S.tipSpell().ready; P.mana = 60; const regs = [...new Set(P.hotbar.filter(h => h && h.k === 'spell').flatMap(h => SF.SPELL[h.id].regs || []))], kept = P.pack.items; P.pack.items = kept.filter(i => !regs.includes(i.id)); out.bare = S.newTip(); P.pack.items = kept; const need = SF.SPELL[s0.id].regs[0]; P.pack.items = kept.filter(i => i.id !== need); const s1 = S.tipSpell(); out.one = [s1.n, s1.ready, S.newTip()]; P.pack.items = kept;
    /* a second spell of another reagent in the book and on the bar: with the first one's reagent gone, the second is the one to throw */
    const bk = kept.find(i => i.id === 'spellbook'), sp0 = bk.spells, two = Object.values(SF.SPELL).find(s => s.effect === 'direct' && !s.radius && s.id !== s0.id && s.regs.some(x => !SF.SPELL[s0.id].regs.includes(x)) && P.mana >= s.mp), id2 = Object.keys(SF.SPELL).find(k => SF.SPELL[k] === two), h9 = P.hotbar[5], mg = P.skills && P.skills.magery;
    bk.spells = sp0.concat(id2); P.hotbar[5] = { k: 'spell', id: id2 }; const v0 = SF.SK.value(P, 'magery'); SF.SK.set ? SF.SK.set(P, 'magery', 100) : (P.skills.magery.v = 1000); P.pack.items = kept.filter(i => !two.regs.includes(i.id) && !SF.SPELL[s0.id].regs.includes(i.id)).concat(two.regs.map(x => SF.newItem(x, 5))); const s2 = S.tipSpell(); out.second = [s2.n === two.n, s2.ready, S.newTip().includes(two.n)]; out.dbg = [two.n, two.min, s2.n];
    P.pack.items = kept; bk.spells = sp0; P.hotbar[5] = h9; P.skills.magery.v = Math.round(v0 * 10); return out;""")
  check(r['second'] == [True, True, True], 'the first spell out of reagents, a second one ready: the line names the second', r)
  check(r['full'][0] and not r['dryReady'] and 'not enough mana' in r['dry'] and 'Or press Space' in r['dry'], 'no mana: the line says so and names the weapon in hand', r)
  check(': no ' in r['bare'] and 'Or press Space' in r['bare'], 'no reagents: the line names what is missing', r['bare'])
  r1 = r['one']; check(r1[1] and r1[0] != r['full'][1] or 'no ' in r1[2], 'with one spell’s reagent gone the lack is named, or a spell that can be cast', r)
  # the opening reward (QA356-04): room can come without the number of things changing
  r = R("""const G = S.gqAll(), pay = {}; const kept = P.pack.items; P.pack.items = []; const cap = S.EQ.capFor ? S.EQ.capFor(P) : SF.EQ.capFor(P); SF.addItem(P.pack, SF.newItem('dagger', 1)); while (SF.fitQty(P.pack, SF.newItem('ore', 1), cap) > 0) SF.addItem(P.pack, SF.newItem('ore', 1), cap); 
    const o = P.pack.items.find(i => i.id === 'ore'), out = {}; G.RM1 = { s: 'done', p: [9], at: 1, pendingItems: [{ id: 'leather_cap', qty: 1 }] }; while (SF.fitQty(P.pack, SF.newItem('leather_cap', 1), cap) > 0) o.qty++; S.autoOwed(); out.full = SF.count(P.pack, 'leather_cap');
    const n0 = P.pack.items.reduce((n, i) => n + i.qty, 0); P.pack.items = [SF.newItem('dagger', 1), Object.assign(SF.newItem('bandage', 1), { qty: n0 - 1 })]; out.same = P.pack.items.reduce((n, i) => n + i.qty, 0) === n0 && P.pack.items.length === 2; S.autoOwed(); out.after = SF.count(P.pack, 'leather_cap'); S.autoOwed(); out.once = SF.count(P.pack, 'leather_cap');
    P.pack.items = kept; return out;""")
  check(r == {'full': 0, 'same': True, 'after': 1, 'once': 1}, 'offline: a reward held for want of room comes when the same number of things weighs less, once', r)
  r = R("""const kept = P.pack.items, sent = [], hb = P.hotbar, G = S.gqAll(), old = G.RM1; const ws = { readyState: 1, send: s => sent.push(JSON.parse(s)), addEventListener() {}, close() {} };
    S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, economy: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }); const out = {}, asks = () => sent.filter(m => JSON.stringify(m).includes('claim')).length, cap = SF.EQ.capFor(P);
    G.RM1 = { s: 'active', p: [9, 9, 9, 9], at: 1 }; const own = Object.getOwnPropertyDescriptor(S, 'GT'); out.gt = !!(own && own.set); P.pack.items = []; SF.addItem(P.pack, SF.newItem('ore', 1)); const o = P.pack.items[0]; while (SF.fitQty(P.pack, SF.newItem('leather_cap', 1), cap) > 0) o.qty++; window.__pay = { out, asks, o, kept, old, n: o.qty }; S.owAutoPay(); out.a0 = asks(); return out;""")
  pg.wait_for_timeout(2600); a1 = R("S.owAutoPay(); const a = __pay.asks(); P.pack.items = [Object.assign(SF.newItem('bandage', 1), { qty: __pay.n })]; return a;"); pg.wait_for_timeout(2600); a2 = R("S.owAutoPay(); return __pay.asks();"); pg.wait_for_timeout(2600); a3 = R("S.owAutoPay(); S.owAutoPay(); const a = __pay.asks(); P.pack.items = __pay.kept; S.gqAll().RM1 = __pay.old; S.owStdOnw(null); return a;")
  check([r['a0'], a1, a2, a3] == [0, 0, 1, 1], 'online: no ask while the pack is full, one as soon as it is lighter at the same count, and no stream of them', [r, a1, a2, a3])
  # QA356-05: the bank, and a save that holds two; QA356-08: the body
  r = R("""const out = {}; SF.addItem(P.pack, SF.newItem('royal_letter', 1)); const L = P.pack.items.find(i => i.id === 'royal_letter'), k = S.ents.find(e => e.kind === 'npc' && /^Aldous Penwright/.test(e.name)), home = [P.x, P.y]; P.x = k.x; P.y = k.y + 1.2; P.talkTo = k; S.openPanel('bank'); S.ACT.dep({ u: L.uid }); out.kept = [SF.count(P.pack, 'royal_letter'), SF.count(P.bank, 'royal_letter')]; out.said = S.LOG.slice(-3).map(l => l.t).join(' ');
    const D = SF.newItem('bandage', 1); P.pack.items.push(D); S.ACT.dep({ u: D.uid }); out.other = SF.count(P.bank, 'bandage') > 0; S.closePanel(); [P.x, P.y] = home; SF.addItem(P.bank, SF.newItem('royal_letter', 1)); SF.addItem(P.bank, SF.newItem('royal_letter_open', 1)); S.questTidy(); out.tidy = [SF.count(P.pack, 'royal_letter'), SF.count(P.bank, 'royal_letter'), SF.count(P.bank, 'royal_letter_open')];
    P.pack.items = P.pack.items.filter(i => i !== L); SF.addItem(P.bank, SF.newItem('royal_letter', 1)); S.gqAll().LT1 = { s: 'active', p: [1], at: 1 }; S.questTidy(); out.only = SF.count(P.bank, 'royal_letter'); out.line = S.questObjective().t; out.more = S.gqBlock('LT1'); S.ACT.gqmore({ q: 'LT1' }); out.two = SF.count(P.pack, 'royal_letter'); P.bank.items = P.bank.items.filter(i => i.id !== 'royal_letter' && i.id !== 'royal_letter_open');
    const mk = (dx, ids) => S.addEnt({ kind: 'corpse', name: 'letter thief remains', x: P.x + dx, y: P.y, cont: { items: ids.map(i => SF.newItem(i, 1)) }, expires: S.GT + 99, mine: true }), near = mk(1, ['bandage']), mine = mk(5, ['royal_letter', 'bandage']); out.body = S.thiefBody() === mine; near.online = mine.online = true; near.full = mine.full = true; mine.letter = false; out.none = S.thiefBody(); mine.letter = true; out.marked = S.thiefBody() === mine; S.rmEnt(near); S.rmEnt(mine); S.gqAll().LT1 = { s: 'active', p: [], at: 1 }; return out;""")
  check(r['kept'] == [1, 0] and 'stays with you' in r['said'] and r['other'], 'the bank refuses the letter in words and takes ordinary things', r)
  check(r['tidy'] == [1, 0, 1] and r['only'] == 1 and r['two'] == 0 and 'bank' in r['line'], 'a save with two letters keeps the one in the pack; one that is only in the bank stays, the line says where it is, and Hale gives no other', r)
  check(r['body'] and r['none'] is None and r['marked'], 'the arrow goes to the body with your letter, past a nearer one without it', r)
  # beside the one the errand names, how to talk comes before what to wear
  R("const k = S.ents.find(e => e.kind === 'npc' && /^Sergeant-at-arms Roderic Hale/.test(e.name)); window.__cap = SF.newItem('leather_cap', 1); P.pack.items.push(__cap); delete S.gqAll().LT1; P.sel = null; P.war = false; P.x = k.x + 5; P.y = k.y + 1.2;"); settle(pg, 'Put on')
  r = [pg.evaluate(tip)]; R("const k = S.ents.find(e => e.kind === 'npc' && /^Sergeant-at-arms Roderic Hale/.test(e.name)); P.x = k.x; P.y = k.y + 1.2;"); settle(pg, 'E: talk'); r.append(pg.evaluate(tip));
  check(r[0].startswith('Put on the leather cap') and r[1].startswith('E: talk to Sergeant'), 'the cap in the pack does not hide how to talk to the one you came for', r)
  # ... and Tame stands on the card itself for a tamer, or when the errand asks for it; behind ⋯ for everyone else
  r = R("const G = S.gqAll(), v0 = P.skills.animaltaming.v, t0 = P.cx.track, out = [], on = () => { S.refreshHud(); return !!document.querySelector('#tgt [data-a=abil][data-id=tame]'); }; __h.x = P.x + 2; __h.y = P.y; P.sel = __h; P.skills.animaltaming.v = 0; out.push(on()); P.skills.animaltaming.v = 300; out.push(on()); P.skills.animaltaming.v = 0; for (const q in G) if (G[q].s === 'active') delete G[q]; G.TM1 = { s: 'active', p: [0], at: 1 }; P.cx.track = 'TM1'; out.push(on()); delete G.TM1; P.cx.track = t0; P.skills.animaltaming.v = v0; P.sel = null; return out;")
  check(r == [False, True, True], 'the hare’s card: Tame in plain sight for a tamer and for the taming errand', r)
  # seven journeys, 2026-12-29: between Tobias and his anvil, Interact does what the errand line asks, whichever of the two is nearer
  r = R("""const k = S.ents.find(e => e.kind === 'npc' && /^Tobias Ironhand/.test(e.name)), a = S.STATIONS.find(s => s.k === 'anvil' && Math.hypot(s.x - k.x, s.y - k.y) < 6), G = S.gqAll(), out = {}, step = 'act:interact';
    const at = (f, g) => { const ax = a.x + .5, ay = a.y + .5; P.x = ax + (k.x - ax) * f; P.y = ay + (k.y - ay) * f; g(); S.closePanel(); S.inputRun(step); const w = [S.PANEL, P.talkTo && P.talkTo.name]; S.closePanel(); return w; };
    for (const q in G) if (G[q].s === 'active') delete G[q]; P.sel = null; P.war = false; P.pack.items = P.pack.items.filter(i => i !== window.__cap); at(.6, () => { P.sel = k; });
    G.ED1 = { s: 'active', p: [0], at: 1 }; P.cx.track = 'ED1'; out.work = [S.questObjective().t, at(.55, () => { P.sel = k; }), at(.55, () => { P.sel = null; })];
    const d = Object.assign(SF.newItem('dagger', 1), { mat: 'iron' }); P.pack.items.push(d); G.ED1 = { s: 'active', p: [1], at: 1, mk: [d.uid] }; out.give = [S.questObjective().t, at(.42, () => { P.sel = null; }), at(.42, () => { P.sel = k; })]; delete G.ED1; P.pack.items = P.pack.items.filter(i => i !== d); return out;""")
  check(r['work'][0].startswith('Forge') and [w[0] for w in r['work'][1:]] == ['craft', 'craft'], 'the dagger is still to be forged: E at the anvil opens the forge, though Tobias stands nearer', r['work'])
  check(r['give'][0].startswith(('Give', 'Return')) and all(w[0] and w[0] != 'craft' and (w[1] or '').startswith('Tobias') for w in r['give'][1:]), 'the dagger is made: E beside Tobias opens his window, though the anvil is nearer', r['give'])
  check(not pg.errs, 'no page errors (keyboard)', pg.errs); pg.context.close()
  # the controllers
  pg = start(b, 'mage', pad=True); pg.keyboard.press('Shift'); padpress(pg, 'D-pad up'); pg.wait_for_timeout(200)
  pg.evaluate("() => __SF.plSetLayout('legacy')"); pg.wait_for_timeout(200); follow(pg, 'Legacy controller', padpress)
  t = R("const s = S.tipSpell(), h = P.hotbar; P.hotbar = Array(12).fill(null); P.hotbar[7] = h[s.i]; P.sel = null; const t = S.newTip(); P.hotbar = h; return t;"); check('out of the D-pad’s reach' in t and 'Options, Controls' in t, 'Legacy: a spell in slot 8 is not promised a button', t)
  for i in range(3):
    pg.evaluate("i => { const S = __SF; S.plSetLayout('layered'); const c = S.plLoad(); c.active = i; S.plSave(); }", i); pg.wait_for_timeout(200); t = (pg.evaluate(CALM), pg.wait_for_timeout(200), pg.evaluate(tip))[2]; name = pg.evaluate("() => { const c = __SF.plLoad(); return c.sets[c.active].name; }")
    if re.match(r'Press .+ to pick one', t): follow(pg, f'Layered controller, {name} set', padpress); continue
    m = re.search(r'is in the (.+?) set: hold LB and RB and press (D-pad \w+)', t); check(bool(m) and 'Press  ' not in t, f'Layered controller, {name} set: the line names the set that has it', t)
    if m: padpress(pg, 'LB+RB+' + m[2]); pg.wait_for_timeout(200); now = pg.evaluate("() => { const c = __SF.plLoad(); return c.sets[c.active].name; }"); check(now == m[1], f'  and the press it names goes there', [t, now])
  t = R("const c = S.plLoad(), all = JSON.stringify(c), ids = ['act:cycle', 'act:arm', 'act:interact', 'act:firstaid']; for (const s of c.sets) for (const l of Object.values(s)) if (l && typeof l === 'object') for (const k in l) if (ids.includes(l[k])) l[k] = null; for (const o of [c.face, c.taps]) for (const k in o) if (ids.includes(o[k])) o[k] = null; const out = {}; P.mana = 0; P.sel = null; out.arm = S.newTip(); P.hp = 5; out.aid = S.newTip(); P.hp = SF.maxHp(P); P.mana = 60; out.cyc = S.newTip(); const b = S.plSanitize(JSON.parse(all)); Object.assign(c, b); return out;")
  check('Attack has no button now' in t['arm'] and 'Bandage has no button now' in t['aid'] and all('Press  ' not in x and 'null' not in x and 'undefined' not in x for x in t.values()), 'Layered with those controls cleared (an imported profile): each is said to be missing', t)
  check('RB+D-pad right' in t['cyc'], '  and Next hostile is named where a held RB always has it', t); check(not pg.errs, 'no page errors (controller)', pg.errs); pg.context.close()
  # a phone, upright and on its side
  for view in ({'width': 390, 'height': 844}, {'width': 844, 'height': 390}):
    pg = start(b, 'mage', view=view, touch=True); pg.evaluate(CALM); pg.wait_for_timeout(300); t = pg.evaluate(tip); dry = R("P.mana = 0; const t = S.newTip(); P.mana = 60; return t;"); box = pg.evaluate("() => { const e = document.querySelector('#obj small') || [...document.querySelectorAll('small')].find(x => x.textContent === __SF.newTip()); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, e.scrollWidth - e.clientWidth]; }")
    check(t.startswith('Tap one, then') and 'Press' not in t and 'not enough mana' in dry, f"phone {view['width']}x{view['height']}: words for a finger", [t, dry]); check(box and box[0] >= 0 and box[2] <= view['width'] and box[3] <= view['height'] and box[4] <= 1, '  and they fit on the screen', box); check(not pg.errs, '  no page errors', pg.errs); pg.context.close()
  # Hale's own work counts only your own blade, mace or spear: a mage was told to throw a spell at his rats, and at the cemetery nobody was told anything (2026-12-30)
  pg = start(b, 'mage'); r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, G = S.gqAll(), out = {}, wait = () => { for (let i = 0; i < 8; i++) S.update(.05); }; delete G.LT1; for (const e of [...S.ents]) if (e.kind === 'mon') S.rmEnt(e); P.skills.magery.v = 500; P.mana = 60; for (const x of Object.keys(P.skills)) if (x !== 'magery') P.skills[x].v = 0;
    const foe = (q, step, quest, type, name) => { for (const k of ['BW1', 'CG1']) delete G[k]; if (q === 'CG1') G.BW1 = { s: 'done', p: [1, 2], at: 1 }; G[q] = { s: 'active', p: [], at: 1 }; P.cx.track = q; for (const e of [...S.ents]) if (e.quest) S.rmEnt(e); S.addEnt({ kind: 'mon', type, quest, name, x: P.x + 4, y: P.y, hp: 900, max: 900, speed: 0, state: 'idle', home: { x: P.x, y: P.y } }); P.armed = false; P.sel = null; wait(); return S.newTip(); };
    P.equip.weapon = SF.newItem('dagger', 1); out.yard = foe('BW1', 1, 'yard', 'rat', 'barracks rat'); out.grave = foe('CG1', 0, 'grave', 'skeleton', 'restless skeleton'); P.hp = 10; wait(); out.hurt = S.newTip(); P.hp = SF.maxHp(P); P.equip.weapon = SF.newItem('shortbow', 1); wait(); out.bow = S.newTip(); return out; }""")
  check(all(re.match('Press Space and walk up', r[k]) for k in ('yard', 'grave')), "beside Hale's rats and the skeleton a mage with a dagger is told to strike, not to cast", r)
  check(r['hurt'].startswith('Hurt?') and 'counts here' in r['bow'], 'the skeleton fight tells the hurt to bandage, and a bow that it does not count', r); check(not pg.errs, 'no page errors there', pg.errs)
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
