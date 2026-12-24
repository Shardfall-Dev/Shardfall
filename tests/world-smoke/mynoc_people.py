# Mynoc's people (v0.55, src/mynoc-people.js) in the built game (Playwright + Chrome): the residents and keepers of the rebuilt
# mining town, their routines (shift change, the ore run, the butcher's delivery, the forge, drill, music, the night watch),
# the new shops and the armourer's paid repairs, the counsellor, clerk and shift boss, time skips, leaving the region,
# an old v0.43 save and ?mynocpeople=off.
# usage: python3 tests/world-smoke/mynoc_people.py Shardfall_v0.55.html [/path/to/chrome] [old build for the save check, default Shardfall_v0.43.html from git]
import sys, json, os, subprocess
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.55.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
old = sys.argv[3] if len(sys.argv) > 3 else None
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
SEED = "S => { let a = %d >>> 0; S.setRng(() => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
def page(b, path, q=''):
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.add_init_script(HOLD); pg.goto('file://' + path + q); pg.wait_for_timeout(400)
  return ctx, pg, errs
def new_char(pg, seed=11):
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate('(' + (SEED % seed) + ')(__SF)'); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
J = lambda pg, js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
HELP = """() => { const S = __SF; window.__T = {
  L: () => S.LIFE.npcs, by: n => S.ents.find(e => e.kind === 'npc' && e.name.startsWith(n) && !e.gone),
  hour(h) { S.WS.clock.setHour(S.GT, h); },
  run(sec, each) { const n = Math.round(sec / .05); for (let i = 0; i < n; i++) { S.update(.05); if (each && i % 20 === 0 && each(i * .05)) return i * .05; } return sec; },
  calm() { for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; S.P.stepBudget = 1e9; },
  mynoc: () => S.LIFE.npcs.filter(e => e.life.town === 'mynoc' && !e.gone) }; }"""
ROSTER = ['Jory, forge apprentice', 'Ansel, armourer', 'Odo Harrow, town clerk', 'Pim, courier', 'Wat, stablehand', 'Lark, fiddler', 'Hesk, butcher', 'Dalla, outfitter',
  'Brother Tam, orderly', 'Counsellor Imre Vane', 'Veteran Gorm Ashby', 'Rook, recruit', 'Elsie, recruit', 'Sabine Coll, weighmaster', 'Marrok Dunn, shift boss', 'Tess Copperpot, tinker',
  'Oswin Marl, master builder', 'Fen, surveyor', 'Rurik, tanner', 'Bess Kettleby, publican', 'Garth, ore carter', 'Brannoc, miner', 'Ilsa, miner', 'Cobb, miner', 'Wynn, miner',
  'Foreman Hadley', 'Mother Orla, caravan cook', 'Dace, caravan hand', 'Old Wenna']
KEPT = {'Hobb, Mynoc banker': 'npc:hobb-mynoc-banker', 'Brega, forgemistress': 'npc:brega-forgemistress', 'Tollin, mine stores': 'npc:tollin-mine-stores', 'Sister Ewe, healer': 'npc:sister-ewe-healer',
  'Durn, miner': 'npc:durn-miner', 'Kessa, miner': 'npc:kessa-miner', 'Fennick, woodcutter': 'npc:fennick-woodcutter', 'Mabry, cook': 'npc:mabry-cook'}

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx, pg, errs = page(b, f, '?adv=off&tiers=off'); new_char(pg); J(pg, HELP)   # the whole town runs wherever the player is; tiers are checked in 7

  # 1. who lives in Mynoc: the roster, the kept ids, outfits from the wardrobe, everyone with a home and a day
  r = J(pg, """a => { const S = __SF, T = __T, R = a.roster, K = a.kept; const got = R.map(n => { const e = S.ents.find(x => x.kind === 'npc' && x.name === n); return e ? [n, e.actorId, !!e.life, e.life && e.life.town] : [n, null]; });
    const kept = Object.entries(K).map(([n, id]) => [n, (S.ents.find(x => x.name === n) || {}).actorId === id]);
    const ids = S.ents.filter(e => !e.gone && e.actorId).map(e => e.actorId), dup = ids.length - new Set(ids).size;
    const W = S.SF ? S.SF.WARDROBE : SF.WARDROBE, wd = R.map(n => { const e = S.ents.find(x => x.name === n); const ro = e && W.roleOf ? W.roleOf(e) : null; return [n, ro && ro.role]; });
    const valid = Object.entries(S.LIFE_SCHED).filter(([k, s]) => !S.SIM.validSchedule(s)).map(([k]) => k);
    const wardens = S.ents.filter(e => e.role === 'guard' && e.town === 'mynoc' && /^npc:mynoc-warden/.test(e.actorId)).map(e => [e.actorId, !!(e.life && e.life.watch)]);
    return { got, kept, dup, wd, valid, wardens, n: T.mynoc().length }; }""", {'roster': ROSTER, 'kept': KEPT})
  check(all(x[1] and x[1].startswith('npc:') and x[2] and x[3] == 'mynoc' for x in r['got']), f"all {len(ROSTER)} new Mynoc people exist with stable ids and a life in Mynoc ({r['n']} townsfolk with routines there)", r['got'])
  check(all(k for _, k in r['kept']) and r['dup'] == 0, 'the existing Mynoc people keep their names and ids; no id is used twice', r)
  check(all(x[1] for x in r['wd']) and not r['valid'], 'every new person resolves to a wardrobe role; every schedule covers the whole day', r)
  check(len(r['wardens']) == 4 and sum(1 for _, w in r['wardens'] if w) >= 2, f"four Mynoc wardens, {sum(1 for _, w in r['wardens'] if w)} on the night watch", r['wardens'])

  # 2. a full accelerated day: no journey fails, nobody is stranded, the crews hand over, the haul reaches the stores
  r = J(pg, """() => { const S = __SF, T = __T, L = T.mynoc(); T.calm(); S.WS.clock.setDayMinutes(S.GT, 24); T.hour(4.5); for (const e of L) S.lifeResume(e);
    const failed = new Set(), seen = {}, ev = []; const off = S.WS.bus.on('ShiftChanged', e => ev.push(e.crew)); const s0 = JSON.stringify(S.LIFE.stock.mynoc);
    T.run(24 * 60 + 30, () => { for (const e of L) { if (e.nav && e.nav.state === 'failed') failed.add(e.name); const d = e.life.doing; seen[d] = (seen[d] || 0) + 1; } return false; }); off();
    return { failed: [...failed], seen, crews: [...new Set(ev)], handovers: ev.length, stock: S.LIFE.stock.mynoc, s0, events: S.MYP.events }; }""")
  check(not r['failed'], 'over a whole day no Mynoc journey failed', r)
  check(set(r['crews']) >= {'crewA', 'crewB'} and r['handovers'] >= 4, f"both crews hand over at the mine mouth ({r['handovers']} ShiftChanged events)", r)
  acts = ['muster', 'gather', 'forge', 'fetch', 'drill', 'perform', 'rehearse', 'deliver', 'survey', 'feed', 'wash', 'campfire', 'sleep', 'social']
  check(all(r['seen'].get(a, 0) > 0 for a in acts), 'the town does its day: ' + ', '.join(a for a in acts if r['seen'].get(a, 0) > 0), r['seen'])
  check((r['stock'].get('ore', 0) + r['stock'].get('camp', 0) + r['stock'].get('forge', 0)) > 0, f"the crews' ore reached the town: {r['stock']}", r)

  # 3. the ore run moves the load, never copies it: camp → weigh house → forge
  r = J(pg, """() => { const S = __SF, T = __T, g = T.by('Garth'), st = S.LIFE.stock.mynoc; st.camp = 30; st.ore = 5; st.forge = 0; const tot0 = st.camp + st.ore + st.forge;
    let sold = 0; const off = S.WS.bus.on('ItemTransferred', e => { if (e.item === 'ore' && e.detail && e.detail.to === 'mynoc stores') sold += e.qty; });   // the crews keep selling meanwhile
    S.WS.clock.setDayMinutes(S.GT, 60); T.hour(6.1); S.lifeResume(g); const out = { tow: [] };
    T.run(400, () => { out.tow.push(g.towing); return S.hourOfDay() > 8.6; }); off(); out.cart = g.life.cart || 0; out.tot = st.camp + st.ore + st.forge + out.cart - sold; out.tot0 = tot0; out.sold = sold; out.st = Object.assign({}, st);
    out.towing = [...new Set(out.tow)]; delete out.tow; return out; }""")
  check(r['tot'] == r['tot0'] and r['st']['camp'] < 30 + r['sold'] and r['st']['forge'] > 0, f"Garth loads at the camp, weighs in and takes ore on to the forge; nothing is duplicated (total {r['tot0']} → {r['tot']}, now {r['st']})", r)
  check('orecart' in r['towing'], 'the carter tows the ore cart on his runs (e.towing)', r)

  # 4. shops: real inventories; the weigh house pays more for ore; the armourer repairs for gold
  r = J(pg, """() => { const S = __SF, T = __T, out = {}; T.hour(10); for (const e of T.mynoc()) S.lifeResume(e);
    for (const role of ['armourer', 'butcher', 'outfitter', 'tanner', 'musician', 'weighmaster', 'miner', 'innkeeper', 'tinker']) { const st = S.SHOPS[role] || []; out[role] = [st.length, st.every(id => S.SF.ITEMS[id] && S.SF.PRICES[id] !== undefined)]; }
    out.rate = [S.mypSellRate('weighmaster', 'ore'), S.mypSellRate('smith', 'ore')];
    const a = T.by('Ansel'); S.P.ghost = false; S.P.x = a.x + 1; S.P.y = a.y; S.talk(a); out.panel = S.PANEL;
    const it = S.SF.EQ.make('chain_tunic', { origin: 'npc' }); it.cond = 40; S.SF.addItem(S.P.pack, it); S.SF.addItem(S.P.pack, S.SF.newItem('gold', 500)); const g0 = S.SF.count(S.P.pack, 'gold');
    S.mypRepair({ u: it.uid }); out.repair = [it.cond, it.maxc, g0 - S.SF.count(S.P.pack, 'gold')]; S.closePanel(); return out; }""")
  check(all(v[0] > 0 and v[1] for v in [r[k] for k in ['armourer', 'butcher', 'outfitter', 'tanner', 'musician', 'weighmaster', 'miner', 'innkeeper', 'tinker']]), 'every Mynoc shop sells real goods the rules know', r)
  # Codex QA 2026-12-23: a keeper away from the post answers when the shop opens, whatever the work block of the day is called (Brega 'forge', Lark 'rehearse')
  r2 = J(pg, """() => { const S = __SF, out = {}; for (const n of ['Brega', 'Lark', 'Ansel']) { const e = S.ents.find(e => e.kind === 'npc' && e.name.startsWith(n)), w = e.life.work, doing = e.life.doing, goal = e.life.goal;
    e.life.work = { x: e.x + 40, y: e.y }; e.life.doing = 'social'; e.life.goal = null; S.P.x = e.x + 1; S.P.y = e.y; const n0 = S.LOG.length;
    try { S.talk(e); out[n] = (e.say && (e.say.t || e.say)) || S.LOG.slice(n0).map(l => l.t || l.m || l).join(' '); } catch (x) { out[n] = 'ERROR ' + x.message; } S.closePanel(); Object.assign(e.life, { work: w, doing, goal }); } return out; }""")
  check(all('I open at' in str(v) for v in r2.values()), 'away from the post, every keeper says when the shop opens', r2)
  check(r['rate'][0] > r['rate'][1], f"the Weigh House pays {r['rate'][0]:.0%} for ore, other shops {r['rate'][1]:.0%}", r)
  check(r['panel'] == 'shop' and r['repair'][0] == r['repair'][1] and r['repair'][2] > 0, f"Ansel's shop opens and he repairs a worn chain tunic for {r['repair'][2]} gold", r)

  # 5. people with something to say: the counsellor gives directions, the clerk reads the board, the shift boss the shift board
  r = J(pg, """() => { const S = __SF, T = __T, out = {}; T.hour(10.5); for (const e of T.mynoc()) S.lifeResume(e);
    for (const n of ['Counsellor', 'Odo Harrow', 'Marrok']) { const e = T.by(n); S.P.x = e.life.work.x + .8; S.P.y = e.life.work.y; e.x = e.life.work.x; e.y = e.life.work.y; e.life.doing = 'work'; const n0 = S.LOG.length; S.talk(e); out[n] = S.LOG.slice(n0).map(l => l.t).join(' | '); S.closePanel(); }
    return out; }""")
  check('paces' in r['Counsellor'] and 'bank' in r['Counsellor'], 'the counsellor gives directions in paces and compass points', r)
  check('Notice:' in r['Odo Harrow'] and 'Shift board' in r['Marrok'], 'the clerk reads the noticeboard; the shift boss shows the shift board and the town ore', r)

  # 6. a time skip: everyone stands where the clock says, at once, inside the town
  r = J(pg, """() => { const S = __SF, T = __T, L = T.mynoc().filter(e => e.life.sched); T.hour(3); for (const e of L) S.lifeResume(e);
    const asleep = L.filter(e => e.life.doing === 'sleep').map(e => e.name), awake = L.filter(e => e.life.doing !== 'sleep' && e.life.prof !== 'innkeeper').map(e => e.name + ':' + e.life.doing);
    const out = L.filter(e => !['mynoc', 'mine'].includes(S.zoneAt(Math.floor(e.x), Math.floor(e.y)))).map(e => e.name); return { asleep: asleep.length, n: L.length, awake, out }; }""")
  check(not r['awake'] and not r['out'], f"a skip to 03:00 puts {r['asleep']} of {r['n']} asleep at home at once, nobody outside town", r)

  # 7. leaving the region: tier C stops them, coming back places them by schedule, nobody is duplicated
  ctx.close(); ctx, pg, errs2 = page(b, f, '?adv=off'); new_char(pg); J(pg, HELP); errs += errs2
  r = J(pg, """() => { const S = __SF, T = __T, P = S.P, home = { x: P.x, y: P.y }; const b = T.by('Hobb'); P.x = b.x + 2; P.y = b.y + 2; T.run(5); const n0 = S.ents.filter(e => e.kind === 'npc' && !e.gone).length;
    const v = S.ents.find(e => e.role === 'banker' && e.town === 'vespar'); P.x = v.x + 2; P.y = v.y + 2; T.hour(9); T.run(60); const tierC = T.mynoc().filter(e => e.tier === 'C').length;
    T.hour(15); T.run(30); P.x = b.x + 2; P.y = b.y + 2; T.run(20); const n1 = S.ents.filter(e => e.kind === 'npc' && !e.gone).length;
    const ids = S.ents.filter(e => !e.gone && e.actorId).map(e => e.actorId); const crewB = T.mynoc().filter(e => e.life.prof === 'crewB').map(e => e.life.doing);
    return { n0, n1, dup: ids.length - new Set(ids).size, tierC, crewB }; }""")
  check(r['n0'] == r['n1'] and r['dup'] == 0 and r['tierC'] > 10, f"away in Vespar {r['tierC']} Mynoc folk rest in tier C; back in town nobody is lost or duplicated", r)

  # 8. an old save (made by the previous build) loads: the kept people keep what they remember, the new ones start fresh
  oldf = old
  if not oldf:
    try: oldf = os.path.join('/tmp', 'Shardfall_v0.43.html'); open(oldf, 'wb').write(subprocess.check_output(['git', 'show', 'origin/main:Shardfall_v0.43.html'], cwd=os.path.dirname(f)))
    except Exception as e: oldf = None; print('skip old save: ' + str(e))
  if oldf and os.path.exists(oldf):
    ctx.close(); ctx, pg, errs3 = page(b, os.path.abspath(oldf), '?adv=off'); new_char(pg)
    J(pg, """() => { const S = __SF, d = S.LIFE.npcs.find(e => e.name === 'Durn, miner'); d.life.gold = 777; d.life.mem.note(S.GT, 'talked with', 'player:p1', null, 0); S.save(); }""")
    raw = J(pg, "() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))"); ctx.close()
    ctx, pg, errs4 = page(b, f, '?adv=off'); J(pg, "raw => { localStorage.clear(); const o = JSON.parse(raw); for (const k in o) localStorage.setItem(k, o[k]); }", raw)
    pg.reload(); pg.wait_for_timeout(400); pg.click('[data-c=cont]'); pg.wait_for_timeout(400); J(pg, HELP)
    r = J(pg, """() => { const S = __SF, T = __T, d = T.by('Durn'); return { gold: d.life.gold, knows: d.life.mem.knows('talked with', 'player:p1'), prof: d.life.prof, sabine: !!T.by('Sabine'), n: T.mynoc().length, playing: !!S.P && !S.P.dead }; }""")
    check(r['gold'] == 777 and r['knows'] and r['prof'] == 'crewA' and r['sabine'] and r['playing'], f"a v0.43 save loads: Durn keeps his purse and memory and joins crew A; {r['n']} Mynoc townsfolk", r)
    errs += [e for e in errs4]

  # 9. ?mynocpeople=off leaves every new person out
  ctx.close(); ctx, pg, errs5 = page(b, f, '?adv=off&mynocpeople=off'); new_char(pg)
  r = J(pg, "a => a.filter(n => __SF.ents.some(e => e.name === n)).length", ROSTER)
  check(r == 0, '?mynocpeople=off: none of the new people', r)
  check(not errs and not errs5, 'no page errors', errs[:4] + errs5[:2])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
