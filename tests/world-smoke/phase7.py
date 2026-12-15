# Living World phase 7, step 1 in the built game (Playwright + Chrome): merchant ambushes (master spec §22 "caravan attack", §29 G).
# Brigand's Rest above the cart road; Hale, the caravan guard, walks with Tobin and Tobin waits for him; the camp raids only when
# the cart sets out (never before its time, never with too few); the party lies hidden at an ambush point outside both towns'
# jurisdiction and rises when Tobin is on top of them; Hale fights; Tobin abandons the cart when badly hurt; the raiders carry the
# real cargo (same uids) home, through a save and reload, and drop it in their remains when killed; Tobin goes back for goods left
# on the road; adventurers hear the cry; a raid far from the player plays out with tiers on; ?amb=off; older and broken saves.
# usage: python3 tests/world-smoke/phase7.py Shardfall_v0.46.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.46.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
SEED = "S => { let a = %d >>> 0; S.setRng(() => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:1500])); fails += 0 if ok else 1
def page(b, q='?tiers=off'):
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f + q); pg.wait_for_timeout(400)
  return ctx, pg, errs
def new_char(pg, seed=5):
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate('(' + (SEED % seed) + ')(__SF)'); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'advanced', 'stats': [45, 10, 25], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]]}); pg.wait_for_timeout(300)
def cont(pg, seed=5):
  pg.reload(); pg.wait_for_timeout(400); pg.evaluate('(' + (SEED % seed) + ')(__SF)'); pg.click('[data-c=cont]'); pg.wait_for_timeout(400)
J = lambda pg, js, arg=None: pg.evaluate(js, arg)
HELP = """() => { const S = __SF; window.__T = {
  run(sec, until) { const n = Math.round(sec / .05); for (let i = 0; i < n; i++) { S.update(.05); if (until && i % 2 === 0 && until()) return Math.round(i * .05 * 10) / 10; } return -1; },
  t: () => S.LIFE.trader, hale: () => S.ambEscort(),
  camp: () => S.ambCamp(),
  band: () => S.ents.filter(m => m.kind === 'mon' && m.sp && m.sp.camp === S.ambCamp() && !m.gone && m.hp > 0),
  /* send Tobin on his way now: daylight, his hour at the market over */
  depart() { const L = S.LIFE.trader.life; S.WS.clock.setHour(S.GT, 9); L.phase = 'selling'; L.until = S.GT - 1; L.thinkAt = 0; },
  /* Tobin back at Mynoc market, selling, with Hale (if alive) beside him, and the band rested at the camp */
  reset() { const t = S.LIFE.trader, L = t.life, G = S.LIFE.towns.mynoc, h = S.ambEscort(); S.AMB.raid = null; t.nav = null; L.goal = null; L.lost = null; L.shock = 0; L.hurry = false;
    L.town = t.town = 'mynoc'; L.phase = 'selling'; L.until = 1e12; t.x = G.market.x; t.y = G.market.y; for (let k = 0; k < 30 && !S.canStand(t, t.x, t.y); k++) t.x += .5; t._px = t.x; t._py = t.y; t.hp = t.max;
    if (h && !h.npcDead) { h.x = t.x + 1; h.y = t.y + .5; if (!S.canStand(h, h.x, h.y)) { h.x = t.x; h.y = t.y; } h._px = h.x; h._py = h.y; h.nav = null; h.foe = null; h.life.goal = null; h.hp = h.max; }
    const c = this.camp(); for (const m of this.band()) { m.raid = null; m.target = null; m.state = 'idle'; m.hp = m.max; m.nav = null; m.hidden = false; if (m.raidHome) m.home = m.raidHome; if (Math.hypot(m.x - c.x, m.y - c.y) > 20) { m.x = m.home.x; m.y = m.home.y; m._px = m.x; m._py = m.y; } } },
  /* a camp an earlier scene cut down to the last bandit (scene 6) is cleared and would raid no more: bring it back to strength, as its
     recovery would in time, so a later scene does not depend on how many bandits the dice sent on the last raid */
  refill() { const c = this.camp(); if (!c.cleared && this.band().length >= 2) return; for (let k = 0; k < 40 && this.band().length < Math.min(3, c.cap); k++) { c.clearedAt = S.GT - c.recover - 1; c.nextAt = 0; for (const sp of S.SPAWNS) if (sp.camp === c) sp.next = 0; S.update(.05); }
    for (const m of this.band()) { m.pacified = 0; m.state = 'idle'; } },
  raidNow() { S.AMB.at = S.GT - 1; },
  /* wildlife calmed (on) or back to normal (off). Since v0.43.1 a creature that is struck fights back instead of walking home, so a wolf or a
     rat on the road turns scenes 2-6 into wildlife fights (Hale held up, a raider busy with a wolf); those scenes test the raid, not the ecosystem */
  calm(on) { const c = this.camp(); for (const m of S.ents) if (m.kind === 'mon' && !m.gone && !(m.sp && m.sp.camp === c)) { if (on) { m.pacified = S.GT + 1e9; m.target = null; if (m.state !== 'idle') m.state = 'return'; } else if (m.pacified > S.GT + 1e8) m.pacified = 0; } },
  uids: items => items.map(i => i.uid).sort((a, b) => a - b),
  seq() { const r = S.WS.bus.recent(); return r.length ? r[r.length - 1].seq : 0; },
  ev(type, since, pred) { return S.WS.bus.recent().filter(r => r.type === type && r.seq > (since || 0) && (!pred || pred(r))); } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx, pg, errs = page(b); new_char(pg); J(pg, HELP)

  # 1. the camp, the escort and the ambush point
  r = J(pg, """() => { const S = __SF, T = __T, c = T.camp(), h = T.hale(), sp = S.ambSpot(), tw = ['mynoc', 'vespar'].map(k => S.LIFE.towns[k].center);
    const road = S.ambRoad(), onRoad = Math.min(...road.map(p => Math.hypot(p[0] - sp.x, p[1] - sp.y)));
    return { camp: c && [c.name, Math.round(c.x), Math.round(c.y)], band: T.band().length, types: [...new Set(T.band().map(m => m.type))], hale: h && [h.actorId, h.archetype, h.life.prof, !!h.life.escort, Math.round(S.dist(h, T.t()))],
      sp: [Math.round(sp.x), Math.round(sp.y)], fromTowns: tw.map(t => Math.round(Math.hypot(sp.x - t.x, sp.y - t.y))), fromCamp: Math.round(Math.hypot(sp.x - c.x, sp.y - c.y)), onRoad: Math.round(onRoad * 10) / 10, prot: S.protAt(sp.x, sp.y), raid: S.AMB.raid, at: S.AMB.at === null ? null : Math.round(S.AMB.at - S.GT) } }""")
  check(r['camp'] and r['camp'][0] == "Brigand's Rest" and r['band'] >= 2 and r['types'] == ['bandit'], f"Brigand's Rest above the cart road at {r['camp']}, {r['band']} bandits", r)
  check(r['hale'] and r['hale'][0] == 'npc:hale-caravan-guard' and r['hale'][1] == 'guard' and r['hale'][3] and r['hale'][4] < 6, 'Hale, a guard with a stable id, stands by Tobin', r)
  check(min(r['fromTowns']) >= 80 and r['onRoad'] < 4 and not r['prot'] and r['fromCamp'] < 60, f"the ambush point {r['sp']} is on the road, {r['fromCamp']} m from the camp, {min(r['fromTowns'])} m and more from either town (outside both jurisdictions)", r)
  check(r['raid'] is None, 'no raid at the start of a session', r)

  # 2. Tobin waits for his escort; Hale keeps beside him all the way
  r = J(pg, """() => { const S = __SF, T = __T, t = T.t(), h = T.hale(), L = t.life; T.reset(); T.calm(true); T.depart(); S.AMB.at = S.GT + 1e9;   // no raid on this leg
    h.x = t.x + 25; h.y = t.y; if (!S.canStand(h, h.x, h.y)) h.x = t.x - 25; h._px = h.x; h._py = h.y; h.nav = null; h.life.goal = null;
    const waited = T.run(60, () => L.phase === 'travel'); const gapAtStart = Math.round(S.dist(h, t) * 10) / 10;   /* to the decimetre (2026-12-14: crowd steering left Tobin 0.2 m further from the guard as he set out, 9.55 m, which rounded to 10) */
    let worst = 0, sum = 0, n = 0; const end = T.run(260 * 1.5 / S.SF.MOVE_SCALE, () => {   /* a leg timed at MOVE_SCALE 1.5; the world walks slower since v0.82 */ const d = S.dist(h, t); worst = Math.max(worst, d); sum += d; n++; return L.phase === 'selling'; });
    return { waited, gapAtStart, why0: L.mind.why, worst: Math.round(worst * 10) / 10, mean: Math.round(sum / n * 10) / 10, end, town: L.town } }""")
  check(r['waited'] > 1 and r['gapAtStart'] < 10, f"Tobin waits for Hale ({r['waited']} s) and sets out with him beside him", r)
  check(r['end'] > 0 and r['town'] == 'vespar' and r['mean'] < 4 and r['worst'] < 10, f"Hale keeps beside him all the way to Vespar (mean {r['mean']} m, at most {r['worst']} m)", r)
  r = J(pg, """() => { const S = __SF, T = __T, t = T.t(), h = T.hale(), L = t.life; T.depart(); S.npcDies(h, null);
    const w = T.run(10, () => L.phase === 'travel'); const ok = L.phase === 'travel'; L.phase = 'selling'; L.until = 1e12; return { w, ok, dead: !!h.npcDead } }""")
  check(r['ok'] and r['w'] < 3 and r['dead'], 'with Hale dead, Tobin goes without him (no waiting)', r)
  J(pg, "() => { const S = __SF, h = __T.hale(); S.npcdReturn(h, h.life.post || h.home); }")

  # 3. raids only when the cart sets out, never before their time, never with too few
  r = J(pg, """() => { const S = __SF, T = __T, t = T.t(), L = t.life; const c = T.camp();
    S.AMB.at = S.GT + 999; T.depart(); T.run(8, () => L.phase === 'travel'); const early = !!S.AMB.raid; const why1 = S.AMB.lastWhy;
    L.phase = 'selling'; L.until = 1e12; T.run(3);
    const band = T.band(); for (const m of band.slice(1)) m.state = 'chase';   // the rest are busy: too few free
    T.raidNow(); T.depart(); T.run(8, () => L.phase === 'travel'); const few = !!S.AMB.raid; const why2 = S.AMB.lastWhy;
    for (const m of band) { m.state = 'idle'; m.target = null; } L.phase = 'selling'; L.until = 1e12; T.run(2);
    T.raidNow(); T.run(30); const idle = !!S.AMB.raid;   // no cart on the road: nothing happens however long
    return { early, why1, few, why2, idle } }""")
  check(not r['early'] and 'not yet' in (r['why1'] or ''), 'before the gap has run, the camp lets the cart go by', r)
  check(not r['few'] and 'too few' in (r['why2'] or ''), 'with too few free at the camp, no raid', r)
  check(not r['idle'], 'no cart on the road: no raid, however long', r)

  # 4. a raid with the escort: out, hidden in wait, rising on Tobin, Hale fighting, then over (whatever the outcome)
  J(pg, '(' + (SEED % 11) + ')(__SF)')
  r = J(pg, """() => { const S = __SF, T = __T, t = T.t(), h = T.hale(), L = t.life, s0 = T.seq(); T.reset(); T.calm(true);
    t.hp = t.max; h.hp = h.max; T.raidNow(); T.depart();
    T.run(10, () => !!S.AMB.raid); const Rd = S.AMB.raid; if (!Rd) return { none: S.AMB.lastWhy }; const party = Rd.members.length, cargo = (L.cargo || []).length;
    const tw = T.run(120, () => Rd.phase === 'wait'); const hidden = Rd.members.every(m => m.hidden), atSpot = Rd.members.every(m => Math.hypot(m.x - Rd.spot.x, m.y - Rd.spot.y) < 4);
    const ts = T.run(200, () => Rd.phase === 'strike'); const dStrike = Math.round(Math.hypot(t.x - Rd.spot.x, t.y - Rd.spot.y)), unhidden = Rd.members.every(m => !m.hidden), onHim = Rd.members.filter(m => m.target === t).length, shock = L.shock > S.GT;
    const tf = T.run(240, () => !S.AMB.raid); const fights = T.ev('CombatStarted', s0, e => e.actor === h.actorId).length;
    return { party, cargo, tw, hidden, atSpot, ts, dStrike, unhidden, onHim, shock, tf, fights, last: S.AMB.last, stats: Object.assign({}, S.AMB.stats), home: Rd.members.filter(m => !m.gone && !m.dead && m.hp > 0).every(m => Math.hypot(m.x - T.camp().x, m.y - T.camp().y) < 20), errs: S.FRAME_ERR && S.FRAME_ERR.n } }""")
  check(r.get('party', 0) >= 2 and r['cargo'] > 0, f"Tobin sets out with {r.get('cargo')} kinds of goods and the camp sends {r.get('party')} raiders", r)
  check(r['tw'] >= 0 and r['hidden'] and r['atSpot'], f"they reach the ambush point and lie hidden ({r['tw']} s)", r)
  check(r['ts'] > 0 and r['dStrike'] <= 8 and r['unhidden'] and r['onHim'] >= 1 and r['shock'], f"they rise when Tobin is {r['dStrike']} m away and go for him; he freezes for a moment", r)
  check(r['tf'] > 0 and r['fights'] >= 1, f"Hale fights them ({r['fights']} fights) and the raid ends: {r['last'] and r['last']['why']}", r)
  # 'home' covers the raiders who survived (none when Hale kills all three). It used to cover every camp member not on the raid,
  # which failed whenever one of them was off fighting at that moment (v0.74, seed 11: a bandit who stayed home was 33 m out,
  # chasing Hale, as the last raider fell). A camp member answering a guard is the game working; it is not a raider coming home.
  check(r['stats']['strikes'] >= 1 and (r['stats']['drops'] + r['stats']['escaped'] + r['stats']['kills'] + r['stats']['lost']) >= 1 and r['home'], f"an outcome, the survivors back at the camp: {r['stats']}", r)

  # 5. without the escort: Tobin abandons the cart; the raiders carry the real goods home
  J(pg, '(' + (SEED % 7) + ')(__SF)')
  r = J(pg, """() => { const S = __SF, T = __T, t = T.t(), h = T.hale(), L = t.life; T.reset(); T.refill(); T.calm(true); S.npcDies(h, null);
    t.hp = t.max; T.raidNow(); T.depart(); T.run(10, () => !!S.AMB.raid); const Rd = S.AMB.raid; if (!Rd) return { none: S.AMB.lastWhy };
    const cargo = T.uids(L.cargo); const td = T.run(300, () => Rd.loot || !S.AMB.raid); const pile = Rd.loot, dropped = !!pile && pile.pile, pileUids = pile ? T.uids(pile.cont.items) : [];
    // a raider standing on him may already pick up part of the drop within the same step: count those as on the road too
    const grabbed = T.uids(Rd.members.flatMap(m => m.pack2 ? m.pack2.items : []).filter(it => cargo.includes(it.uid))), onRoad = [...pileUids, ...grabbed].sort((a, b) => a - b);
    const hpF = Math.round(t.hp / t.max * 100) / 100, emptyCart = (L.cargo || []).length;
    const tp = T.run(200, () => Rd.phase === 'home' || !S.AMB.raid); window.__carriers = Rd.members.filter(m => m.carryN > 0).map(m => m.actorId);
    const carried = T.uids(Rd.members.flatMap(m => m.carryN > 0 ? m.pack2.items : []).filter(it => cargo.includes(it.uid)));
    return { cargo, dropped, pileUids, onRoad, hpF, emptyCart, tp, carried, carriers: window.__carriers, alive: !t.npcDead, pileLeft: pile && !pile.gone ? pile.cont.items.length : 0 } }""")
  check(r.get('dropped') and r['onRoad'] == sorted(r['cargo']) and r['emptyCart'] == 0 and r['hpF'] < 0.45, f"badly hurt ({r.get('hpF')}), Tobin abandons the cart: the same {len(r.get('cargo', []))} items lie on the road", r)
  check(r['tp'] > 0 and r['carried'] == r['cargo'] and len(r['carriers']) >= 1 and r['pileLeft'] == 0, f"the raiders pick up every item (same uids) between {len(r['carriers'])} of them and head home", r)
  # 'back': each carrier finished the raid at home and is now within its camp territory. Once home a bandit roams its
  # territory again (ECO.bandit.terr from its own home spot), so a fixed 20 m from the camp centre failed whenever the first
  # one home had wandered off before the last arrived (v0.92 cemeteries shifted the seeded stream: 22 m, roaming).
  r = J(pg, """() => { const S = __SF, T = __T; const t = T.run(200, () => !S.AMB.raid); const c = T.camp(); const cs = window.__carriers.map(id => S.ents.find(m => m.actorId === id)).filter(Boolean);
    S.save(); const sv = JSON.parse(localStorage.getItem('shardfall.save.v1')), carry = sv.life.amb.carry;
    return { t, back: cs.every(m => !m.raid && Math.hypot(m.x - m.home.x, m.y - m.home.y) <= S.ECO.bandit.terr + 2 && Math.hypot(m.x - c.x, m.y - c.y) < 30), carry: carry.map(c => [c.id, c.items.length]), uidOk: sv.uid > Math.max(0, ...carry.flatMap(c => c.items.map(i => i.uid))),
      held: Object.fromEntries(cs.map(m => [m.actorId, T.uids(m.pack2.items)])) } }""")
  held = r['held']
  check(r['t'] >= 0 and r['back'] and len(r['carry']) == len(held) and r['uidOk'], f"back at Brigand's Rest; the save holds what each raider carries ({r['carry']}), the uid counter ahead", r)
  cont(pg); J(pg, HELP)
  r = J(pg, """held => { const S = __SF; const out = {}; for (const id in held) { const m = S.ents.find(e => e.actorId === id); out[id] = m && m.pack2 ? m.pack2.items.map(i => i.uid).sort((a, b) => a - b) : null; } return { out, dropped: S.AMB.loadDropped, stats: S.AMB.stats.drops } }""", held)
  check(r['out'] == held and not r['dropped'] and r['stats'] >= 1, 'after the reload the same raiders carry exactly the same items; the counters come back', r)
  r = J(pg, """held => { const S = __SF; const id = Object.keys(held)[0], m = S.ents.find(e => e.actorId === id); S.killMon(m, null); const rem = S.ents.find(c => c.kind === 'corpse' && c.mon === 'bandit' && !c.gone && Math.hypot(c.x - m.x, c.y - m.y) < .1);
    return { rem: rem ? rem.cont.items.map(i => i.uid) : null, want: held[id] } }""", held)
  check(r['rem'] is not None and all(u in r['rem'] for u in r['want']), 'a raider killed drops what it carried in its remains (the same items, nothing rolled in their place lost)', r)

  # 6. goods left on the road: Tobin goes back for them once the raiders are gone
  J(pg, '(' + (SEED % 7) + ')(__SF)')
  r = J(pg, """() => { const S = __SF, T = __T, t = T.t(), h = T.hale(), L = t.life; T.reset(); T.calm(true); if (!h.npcDead) S.npcDies(h, null); for (const m of T.band()) m.carryN = 0;
    t.hp = t.max; T.raidNow(); T.depart(); T.run(10, () => !!S.AMB.raid); const Rd = S.AMB.raid; if (!Rd) return { none: S.AMB.lastWhy }; const cargo = T.uids(L.cargo);
    /* every step, not T.run's every other one: a raider standing beside Tobin when he drops the cart can grab a share in the very next
       step (seen when the dice changed with v0.93), and what a raider carries goes into its remains, not back onto the road */
    for (let i = 0; i < 6000 && !Rd.loot && S.AMB.raid; i++) S.update(.05); if (!Rd.loot) return { noDrop: true, last: S.AMB.last };
    const left = T.uids(Rd.loot.cont.items); for (const m of Rd.members.slice()) S.killMon(m, null);   // someone cuts them down before they reach the goods
    for (const m of S.ents.slice()) if (m.kind === 'mon' && !m.gone && !m.raid && Math.hypot(m.x - Rd.loot.x, m.y - Rd.loot.y) < 40) S.rmEnt(m);   // v0.103: a wild highwayman of the living wilds by the goods would (rightly) keep Tobin away; this checks the raid
    /* Gilt Maw (four new swamp spawners) moved the dice so the cart fell 33 m from Brigand's Rest: the camp's own fresh bandits idled by the
       goods and (rightly) kept Tobin away until he gave up. This checks the raid, so keep the camp's next bandits clear of the goods too. */
    const clear = () => { for (const m of S.ents.slice()) if (m.kind === 'mon' && !m.gone && !m.raid && m.type === 'bandit' && Math.hypot(m.x - Rd.loot.x, m.y - Rd.loot.y) < 20) S.rmEnt(m); };
    const tr = T.run(120, () => { clear(); return S.AMB.stats.recovered > 0 && !S.AMB.raid; });   /* the raid ends on the next half-second raid check, which can come just after the goods are back */ return { cargo, left, tr, back: T.uids(L.cargo), recovered: S.AMB.stats.recovered, raid: !!S.AMB.raid, phase: L.phase } }""")
  check(r.get('tr', -1) > 0 and r['left'] == r['cargo'] and r['back'] == r['cargo'] and not r['raid'], f"with the raiders gone, Tobin goes back for his goods: all {len(r.get('cargo', []))} back on the cart ({r.get('tr')} s)", r)
  r = J(pg, "() => { const L = __T.t().life; const t = __T.run(200, () => L.phase === 'selling'); return { t, town: L.town } }")
  check(r['t'] > 0, f"and carries on to {r['town']}", r)

  # 7. adventurers hear the cry
  J(pg, '(' + (SEED % 13) + ')(__SF)')
  r = J(pg, """() => { const S = __SF, T = __T, t = T.t(), L = t.life, h = T.hale(); T.reset(); T.refill(); T.reset(); if (!h.npcDead) S.npcDies(h, null);
    t.hp = t.max; T.raidNow(); T.depart(); T.run(10, () => !!S.AMB.raid); const Rd = S.AMB.raid; if (!Rd) return { none: S.AMB.lastWhy };
    T.run(200, () => Rd.phase === 'strike'); for (const m of S.ents) if (m.kind === 'mon' && !(m.sp && m.sp.camp === T.camp())) m.pacified = 1e12;   // the wildlife lulled: this checks the cry, not a stray wolf
    const a = S.ADV.list.find(e => !e.adv.crim && !e.ghost); a.adv.thinkAt = 1e12; a.foe = null;   // held where it is placed until the cry (it would otherwise wander off after its own game)
    a.x = t.x + 14; a.y = t.y + 12; for (let k = 0; k < 40 && !S.canStand(a, a.x, a.y); k++) a.x += 1; a._px = a.x; a._py = a.y; a.nav = null; a.adv.mode = 'hunt'; a.adv.ground = { x: a.x, y: a.y }; a.adv.spot = { x: a.x, y: a.y }; a.adv.groundAt = S.GT; a.hp = a.max;
    const c0 = S.AMB.stats.called; T.run(200, () => S.AMB.stats.called > c0 || !S.AMB.raid); a.adv.thinkAt = 0;
    return { called: S.AMB.stats.called - c0, ground: a.adv.ground && Math.round(Math.hypot(a.adv.ground.x - t.x, a.adv.ground.y - t.y)), why: a.adv.why && a.adv.why[0], name: a.name } }""")
  check(r.get('called', 0) >= 1 and r['ground'] is not None and r['ground'] < 15, f"{r.get('name')}, hunting 20 m away as the bandits rise, hears Tobin's cry and makes the road its hunting ground ({r.get('why')})", r)
  J(pg, "() => { __T.run(300, () => !__SF.AMB.raid); }")
  check(not errs, 'no page errors through the raids', errs[:5])
  ctx.close()

  # 8. tiers on, the player far away at the Quay: the raid still plays out step by step
  ctx, pg, errs = page(b, ''); new_char(pg, 9); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T, t = T.t(), L = t.life; T.reset(); T.raidNow(); T.depart(); T.run(10, () => !!S.AMB.raid); const Rd = S.AMB.raid; if (!Rd) return { none: S.AMB.lastWhy };
    let tiers = new Set(); const end = T.run(400, () => { for (const m of Rd.members) tiers.add(m.tier); return !S.AMB.raid; });
    return { far: Math.round(Math.hypot(S.P.x - Rd.spot.x, S.P.y - Rd.spot.y)), tiers: [...tiers], end, strikes: S.AMB.stats.strikes, last: S.AMB.last } }""")
  check(r.get('far', 0) > 500 and r['tiers'] == ['A'] and r['end'] > 0 and r['strikes'] == 1, f"{r.get('far')} m from the player, raiders on the move are simulated every step (tiers {r.get('tiers')}) and the raid runs its course: {r.get('last') and r['last']['why']}", r)
  # 9. older saves and broken rows
  J(pg, """() => { const S = __SF; S.save(); const sv = JSON.parse(localStorage.getItem('shardfall.save.v1')); delete sv.life.amb; localStorage.setItem('shardfall.save.v1', JSON.stringify(sv)); }""")
  cont(pg, 9); J(pg, HELP)
  r = J(pg, "() => ({ raid: __SF.AMB.raid, at: __SF.AMB.at, hale: !!__T.hale(), stats: __SF.AMB.stats.raids })")
  check(r['raid'] is None and r['hale'] and r['stats'] == 0, 'a save from before v0.46 (no raids block) loads: Hale is there, no raid, counters fresh', r)
  J(pg, """() => { const S = __SF; S.save(); const sv = JSON.parse(localStorage.getItem('shardfall.save.v1')); sv.life.amb = { v: 1, in: 30, stats: { raids: 2 }, raid: { phase: 'strike', members: [{ id: 'mon:nobody:1', hx: 1, hy: 1 }] }, carry: [{ id: 'mon:nobody:1', items: [{ uid: 999999, id: 'ironbar', qty: 2 }] }] }; localStorage.setItem('shardfall.save.v1', JSON.stringify(sv)); }""")
  cont(pg, 9); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, c = S.ambCamp(); const pile = S.ents.find(e => e.kind === 'corpse' && e.pile && e.name === 'stolen goods' && !e.gone); return { raid: S.AMB.raid, dropped: S.AMB.loadDropped, pile: pile ? pile.cont.items.map(i => i.uid) : null, near: pile ? Math.round(Math.hypot(pile.x - c.x, pile.y - c.y)) : null, raids: S.AMB.stats.raids, at: Math.round(S.AMB.at - S.GT) } }""")
  check(r['raid'] is None and r['dropped'] == {'member': 1, 'carrier': 1} and r['pile'] == [999999] and r['near'] < 5 and r['raids'] == 2 and r['at'] <= 30, "a raider no longer in the world: dropped and counted, its goods left at the camp (never lost, never doubled)", r)
  r = J(pg, "() => { __SF.DEV.on = true; return __SF.ambDev(); }")
  check('ambushes:' in r and 'escort' in r, 'the developer panel shows the raids and the escort', r[:200])
  check(not errs, 'no page errors with tiers on and through the reloads', errs[:5])
  ctx.close()

  # 10. ?amb=off: no escort, no raids
  ctx, pg, errs = page(b, '?tiers=off&amb=off'); new_char(pg); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T, L = T.t().life; T.raidNow(); T.depart(); const w = T.run(10, () => L.phase === 'travel'); T.run(60); return { hale: !!T.hale(), w, raid: S.AMB.raid, raids: S.AMB.stats.raids, guard: S.ents.some(e => e.name === 'Hale, caravan guard') } }""")
  check(not r['hale'] and not r['guard'] and r['w'] >= 0 and r['raid'] is None and r['raids'] == 0, '?amb=off: no Hale, Tobin sets out at once, no raid', r)
  check(not errs, 'no page errors with ?amb=off', errs[:5])
  ctx.close(); b.close()

print('\nphase 7 step 1 (merchant ambushes): ' + ('all checks pass' if not fails else f'{fails} FAILED')); sys.exit(1 if fails else 0)
