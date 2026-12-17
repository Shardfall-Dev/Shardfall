# Living World phase 7, the last steps, in the built game (Playwright + Chrome; master spec §17, §18, §21, §22, §25, §29 G, v0.92):
# NPC healing and recovery (a hurt townsperson walks to the town healer and is treated until fit; poison is cured; Hale patches up
# Tobin), the market (real stock, prices within bounds, sold out, essentials never out, the keeper's purse, restocking from the
# town's stores, the merchant's cargo, saved and loaded, an older save without it, ?mkt=off), road trips (Scalemire's lizardmen on
# the road, Cutpurse Hollow's bandits lying in wait beside it, harpies and trolls staying home), distant fights with an adventurer
# settled (and never beside you), and an NPC dungeon expedition to the Sunken Bell (supplies, the journey, inside, the retreat when
# one is badly hurt, home, the dungeon resting, saved).
# usage: python3 tests/world-smoke/phase7c.py Shardfall_v0.92.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.92.html')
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
  camp: k => S.ECOS.camps.get(k),
  band: k => S.ents.filter(m => m.kind === 'mon' && m.sp && m.sp.camp === S.ECOS.camps.get(k) && !m.gone && m.hp > 0),
  hold() { for (const c of S.ECOS.camps.values()) c.sortieAt = 1e12; },
  send(k) { const c = this.camp(k); c.sortieAt = S.GT - 1; this.run(1.1); return c.sortie && c.sortie.sortie ? c.sortie : null; },
  clear(pts, keep) { for (const m of S.ents.slice()) if (m.kind === 'mon' && !m.gone && !(keep && keep(m)) && pts.some(p => Math.hypot(m.x - p.x, m.y - p.y) < 110)) S.rmEnt(m); },
  put(e, x, y) { e.x = x; e.y = y; e._px = x; e._py = y; e.nav = null; },
  seq() { const r = S.WS.bus.recent(); return r.length ? r[r.length - 1].seq : 0; },
  ev(type, since, pred) { return S.WS.bus.recent().filter(r => r.type === type && r.seq > (since || 0) && (!pred || pred(r))); },
  roadDist(k, x, y) { const r = S.PATROL.roads.find(r => r.k === k); return Math.min(...r.pts.map(p => Math.hypot(p[0] - x, p[1] - y))); },
  keeper: role => S.ents.find(n => n.kind === 'npc' && n.role === role && n.town === 'mynoc' && !n.gone) || S.ents.find(n => n.kind === 'npc' && n.role === role && !n.gone),
  mon(type, x, y) { const d = S.MON[type]; return S.addEnt({ kind: 'mon', type, name: d.n, x, y, hp: d.hp, max: d.hp, state: 'idle', home: { x, y }, sect: 0, ward: 0 }); } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx, pg, errs = page(b, '?tiers=off&adv=off'); new_char(pg); J(pg, HELP)

  # 1. a hurt townsperson goes to the healer, is treated until fit; a poisoned one is cured
  r = J(pg, """() => { const S = __SF, T = __T; S.WS.clock.setHour(S.GT, 10); const H = S.recHealers(); const h = H.vespar;
    const e = S.LIFE.npcs.find(o => o.life && o.life.town === 'vespar' && !o.life.escort && o.life.prof !== 'trader' && o.life.prof !== 'guard' && Math.hypot(o.x - h.x, o.y - h.y) > 12);
    T.clear([e, h]); e.hp = Math.round(e.max * .3); const s0 = T.seq(); let seekAt = -1, dmin = 1e9, d0 = Math.round(Math.hypot(e.x - h.x, e.y - h.y));
    const t = T.run(400, () => { if (seekAt < 0 && e.life.seek) seekAt = S.GT; if (e.life.seek) dmin = Math.min(dmin, Math.hypot(e.x - h.x, e.y - h.y)); return seekAt >= 0 && !e.life.seek; });
    const healed = T.ev('ActorHealed', s0, x => x.actor === e.actorId && x.source === h.actorId);
    return { healers: Object.keys(H), who: e.name, sought: seekAt >= 0, d0, there: dmin < 4, d: Math.round(dmin * 10) / 10, hpF: Math.round(e.hp / e.max * 100), t, treated: healed.length, by: h.name, seek: !!e.life.seek, back: e.life.goal ? e.life.goal.act : null } }""")
  check(sorted(r['healers']) == ['moonglen', 'mynoc', 'skara', 'vespar'], 'every Anniabreen town has its healer found', r)
  check(r['sought'] and r['there'] and r['d'] < 4, f"{r['who']} at 30% walks {r['d0']} m to {r['by']} (within {r['d']} m of them)", r)
  check(r['treated'] >= 1 and r['hpF'] >= 90 and not r['seek'] and r['t'] > 0, f"is treated {r['treated']} times there and goes back to the day at {r['hpF']}% (after {r['t']} s)", r)
  r = J(pg, """() => { const S = __SF, T = __T, h = S.recHealers().mynoc; const e = S.LIFE.npcs.find(o => o.life && o.life.town === 'mynoc' && !o.life.escort && o.life.prof !== 'trader' && o.life.prof !== 'guard');
    T.clear([h, e]); e.poison = { tier: 1, ticks: 99, next: S.GT + 99 }; const t = T.run(300, () => !e.poison); return { t, who: e.name, cured: !e.poison, hp: e.hp > 0 } }""")
  check(r['cured'] and r['hp'], f"poisoned, {r['who']} goes to Mynoc's healer and is cured ({r['t']} s)", r)
  r = J(pg, """() => { const S = __SF, T = __T, t = S.LIFE.trader, h = S.LIFE.escort; if (!t || !h) return { none: true }; T.clear([t]); T.put(h, t.x + 1.2, t.y + .5); t.hp = Math.round(t.max * .4); const s0 = T.seq(), hp0 = t.hp;
    T.run(40, () => t.hp >= t.max * .75); return { hp0, hp: Math.round(t.hp), by: T.ev('ActorHealed', s0, x => x.actor === t.actorId && x.source === h.actorId).length, max: t.max } }""")
  check(r.get('by', 0) >= 1 and r['hp'] > r['hp0'], f"Hale bandages the hurt merchant ({r.get('by')} times: {r.get('hp0')} → {r.get('hp')} of {r.get('max')})", r)

  # 2. the market
  r = J(pg, """() => { const S = __SF, T = __T, n = T.keeper('smith'), tg = S.mktShop(n).s.sword; const p0 = S.mktPriceOf(n, 'sword');
    const buys = []; for (let i = 0; i < 8; i++) buys.push(S.mktBuy(n, 'sword', 1, 1e6)); const ok = buys.filter(x => x.ok).length, refused = buys.find(x => !x.ok);
    const p1 = S.mktPriceOf(n, 'sword'), left = S.mktLeft(n, 'sword');
    const pv = T.keeper('provisioner') || T.keeper('innkeeper'); let bOk = 0; for (let i = 0; i < 40; i++) if (S.mktBuy(pv, 'bandage', 10, 1e6).ok) bOk++;
    return { town: n.town, tg, p0, ok, refused: refused && refused.reason, p1, left, bOk, bp: S.mktPriceOf(pv, 'bandage'), base: S.SF.PRICES.sword, bbase: S.SF.PRICES.bandage, hi: S.SIM.MKT_CFG.hi, tf: S.mktDefs(n).find(d => d.id === 'sword').tf } }""")
  r['list'] = r['base']; r['base'] = round(r['list'] * r['tf'])   # SBX-5: Mynoc has plenty of metalwork (shared/towntrade.js), so its usual price is the list price × the town's factor
  check(r['tf'] < 1 and r['p0'] == r['base'] and r['ok'] == r['tg'] and r['refused'] and 'Sold out' in r['refused'] and r['left'] == 'sold out', f"Mynoc's smith has {r['tg']} swords at {r['p0']} gp; they can be bought out, then 'sold out'", r)
  check(r['p1'] == round(r['list'] * min(r['hi'], r['hi'] * r['tf'])), f"scarce, the price rises to its cap ({r['p1']} gp: ×1.5 × Mynoc's factor)", r)
  check(r['bOk'] == 40 and r['bp'] == round(r['bbase'] * r['hi']), f"bandages never run out (400 bought), at the top price ({r['bp']} gp) once the shelf is bare", r)
  r = J(pg, """() => { const S = __SF, T = __T, n = T.keeper('smith'), sh = S.mktShop(n), st = S.LIFE.stock.mynoc; const forge0 = st.forge = 40; sh.s.sword = 0; sh.t = S.GT; const hl = S.WS.clock.secondsPerHour();
    sh.t = S.GT - hl * 4; S.mktShop(n); const after = sh.s.sword; const used = forge0 - st.forge;
    sh.s.sword = 0; st.forge = 0; sh.t = S.GT - hl * 4; S.mktShop(n); const dry = sh.s.sword;
    return { after, used, dry } }""")
  check(r['after'] >= 1 and r['used'] > 0, f"four game hours later the smith has made a sword again from the forge's iron ({r['used']} drawn from the stores)", r)
  check(0 < r['dry'] < .5, f"with the forge idle, only a trickle ({round(r['dry'], 2)} of a sword)", r)
  r = J(pg, """() => { const S = __SF, T = __T; const n = T.keeper('tailor') || T.keeper('provisioner'); const sh = S.mktShop(n); sh.g = 10; const it = S.SF.newItem('cloth', 50); const each = S.mktSellPrice(n, it); const q = S.mktSell(n, it, 50); const rest = S.mktSell(n, it, 50), again = S.mktSell(n, it, 50);
    return { each, sold: q.qty, gold: q.gold, short: q.short, rest: rest.ok ? rest.gold : 0, purse: sh.g, again: again.ok, why: again.reason } }""")
  # GP-01: cloth costs under a coin each, so shops buy it by the lot (SF.LOT_RATE); a 10-gold purse still runs dry
  check(r['sold'] < 50 and r['short'] and r['gold'] + r['rest'] <= 10 and not r['again'], f"a keeper with 10 gold buys only {r['sold']} cloth of 50 (for {r['gold']} gold), then nothing: \"{r['why']}\"", r)
  r = J(pg, """() => { const S = __SF, T = __T, t = S.LIFE.trader; const ks = S.mktKeepers()[t.life.town === 'mynoc' ? 'vespar' : 'mynoc'] || []; const town = t.life.town === 'mynoc' ? 'vespar' : 'mynoc';
    const id = ks.map(k => S.mktDefs(k)[0]).find(Boolean); if (!id) return { none: true }; const k = ks.find(k => S.mktDefs(k)[0] === id), sh = S.mktShop(k); sh.s[id.id] = 0;
    const n = S.mktDeliver(town, [{ id: id.id, qty: 3 }]); return { id: id.id, n, now: sh.s[id.id], town } }""")
  check(r.get('n', 0) >= 1 and r['now'] == r['n'], f"the merchant's cargo goes onto {r.get('town')}'s shelves ({r.get('n')} {r.get('id')})", r)
  r = J(pg, """() => { const S = __SF, T = __T, n = T.keeper('smith'); S.mktShop(n).s.sword = 0; S.mktShop(n).s.dagger = 1; S.save(); const sv = JSON.parse(localStorage.getItem('shardfall.save.v1')); return { rows: (sv.life.mkt || []).length, key: n.actorId } }""")
  cont(pg); J(pg, HELP)
  r2 = J(pg, """k => { const S = __SF, n = S.ents.find(o => o.actorId === k); const s = S.mktShop(n); return { sword: Math.floor(s.s.sword), dagger: Math.floor(s.s.dagger), left: S.mktLeft(n, 'sword') } }""", r['key'])
  check(r['rows'] >= 20 and r2['sword'] == 0 and r2['dagger'] == 1 and r2['left'] == 'sold out', f"saved ({r['rows']} shops) and loaded: the sold-out swords are still sold out", {'save': r, 'load': r2})
  J(pg, """() => { const sv = JSON.parse(localStorage.getItem('shardfall.save.v1')); delete sv.life.mkt; delete sv.life.exp; localStorage.setItem('shardfall.save.v1', JSON.stringify(sv)); }""")
  cont(pg); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T, n = T.keeper('smith'); return { sword: S.mktShop(n).s.sword, price: S.mktPriceOf(n, 'sword'), base: Math.round(S.SF.PRICES.sword * S.mktDefs(n).find(d => d.id === 'sword').tf) } }""")
  check(r['sword'] >= 1 and r['price'] == r['base'], 'a save from before the market loads with every shop full at the usual prices', r)
  check(not errs, 'no page errors (recovery, market, reloads)', errs[:5])
  ctx.close()

  # 3. road trips
  ctx, pg, errs = page(b, '?tiers=off&adv=off&exp=off'); new_char(pg); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T; S.WS.clock.setHour(S.GT, 10); T.hold(); const c = T.camp('scalemire'); T.clear([c], m => m.sp && m.sp.camp === c); const L = T.send('scalemire'); if (!L) return { none: true, stats: S.PATROL.stats };
    const s = L.sortie; return { type: L.type, kind: s.kind, road: s.road, n: s.route.length, party: T.band('scalemire').filter(o => o === L || o.leader === L).map(o => o.type), onRoad: Math.max(...s.route.map(p => T.roadDist(s.road, p.x, p.y))),
      bad: s.route.filter(p => S.protAt(Math.floor(p.x), Math.floor(p.y))).length } }""")
  check(r.get('type') == 'lizardman' and r.get('kind') == 'patrol' and r.get('n', 0) >= 2 and r.get('onRoad', 99) < 5 and r.get('bad') == 0 and all(t == 'lizardman' for t in r.get('party', [])), f"Scalemire sends {len(r.get('party', []))} lizardmen (not its slimes) on a patrol of the {r.get('road')} road, {r.get('n')} waypoints on it", r)
  # keep the road clear while they walk: a wild creature that wanders in (any spawn change shifts which) turns the patrol into a chase
  r = J(pg, """() => { const S = __SF, T = __T, c = T.camp('scalemire'), L = c.sortie; const t = T.run(500, () => { T.clear([c], m => m.sp && m.sp.camp === c); return !L.sortie; }); return { t, home: Math.round(Math.hypot(L.x - L.home.x, L.y - L.home.y)) } }""")
  check(r['t'] > 0 and r['home'] < 6, f"they walk it and come home ({r['t']} s)", r)
  r = J(pg, """() => { const S = __SF, T = __T; T.hold(); const c = T.camp('cutpurse'); T.clear([c], m => m.sp && m.sp.camp === c); const L = T.send('cutpurse'); if (!L) return { none: true };
    const s = L.sortie; T.clear(s.route, m => m.sp && m.sp.camp === c); let hid = false; const t = T.run(300, () => { if (L.sortie && L.sortie.phase === 'wait' && L.hidden) hid = true; return hid; });
    return { kind: s.kind, road: s.road, hid, t, act: L.act, end: Math.round(T.roadDist(s.road, L.x, L.y)) } }""")
  check(r.get('kind') == 'lurk' and r.get('hid') and r.get('end', 99) < 8, f"Cutpurse Hollow's bandits go down to the {r.get('road')} road and lie hidden beside it ({r.get('act')})", r)
  r = J(pg, """() => { const S = __SF, T = __T; const out = {}; for (const k of ['trollgate', 'harpyroost', 'silkwood']) { const c = T.camp(k); c.sortieAt = S.GT - 1; T.run(1.1); out[k] = !!(c.sortie && c.sortie.sortie); } return out; }""")
  check(not any(r.values()), 'harpies, trolls and spiders keep their ground (no road trips)', r)
  check(not errs, 'no page errors (road trips)', errs[:5])
  ctx.close()

  # 4. a distant fight with an adventurer is settled; beside you it is fought blow by blow
  ctx, pg, errs = page(b, '?exp=off'); new_char(pg); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T; const e = S.ADV.list.find(o => !o.adv.crim); const far = { x: S.P.x + 600, y: S.P.y }; let spot = null;
    for (let k = 0; k < 400 && !spot; k++) { const x = 900 + (k % 20) * 30, y = 600 + Math.floor(k / 20) * 30; if (S.canStand(e, x, y) && S.canStand({ kind: 'mon' }, x + 2, y) && !S.protAt(Math.floor(x), Math.floor(y)) && !S.levelAt(Math.floor(x), Math.floor(y)) && Math.hypot(x - S.P.x, y - S.P.y) > 400) spot = { x, y }; }
    T.clear([spot]); T.put(e, spot.x, spot.y); const m = T.mon('orc', spot.x + 2, spot.y); e.foe = m; m.target = e; m.state = 'chase'; e.adv.mode = 'fight'; e.lastCombat = S.GT; const s0 = T.seq();
    S.TIER.on = true; T.run(2.5); const ended = T.ev('CombatEnded', s0, x => x.detail && x.detail.outcome === 'settled at a distance' && x.detail.adventurers >= 1);
    const body = S.ents.find(c => c.kind === 'corpse' && c.mon === 'orc' && Math.hypot(c.x - spot.x, c.y - spot.y) < 20);
    return { settled: ended.length, orc: m.gone || m.hp <= 0, ghost: e.ghost, advKill: body ? body.advKill : null, who: e.actorId, mode: e.adv.mode } }""")
  check(r['settled'] == 1 and (r['orc'] or r['ghost'] or r['mode'] == 'flee'), f"an adventurer's fight with an orc 600 m away is settled at once ({'the orc died' if r['orc'] else 'the adventurer ' + ('fell' if r['ghost'] else 'got away')})", r)
  check(not r['orc'] or r['advKill'] == r['who'], "the orc's body is the adventurer's own kill (it may loot it)", r)
  r = J(pg, """() => { const S = __SF, T = __T; const e = S.ADV.list.find(o => !o.adv.crim && !o.ghost); const x = S.P.x + 3, y = S.P.y + 1; T.put(e, x, y); const m = T.mon('orc', x + 2, y); e.foe = m; m.target = e; m.state = 'chase'; e.adv.mode = 'fight'; e.lastCombat = S.GT; e.patSettled = -99; const s0 = T.seq();
    T.run(2.5); return { settled: T.ev('CombatEnded', s0, x => x.detail && x.detail.outcome === 'settled at a distance' && x.detail.adventurers >= 1).length } }""")
  check(r['settled'] == 0, 'the same fight beside you is fought blow by blow', r)
  check(not errs, 'no page errors (distant fights)', errs[:5])
  ctx.close()

  # 5. a dungeon expedition to the Sunken Bell
  ctx, pg, errs = page(b, '?tiers=off'); new_char(pg); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T; S.WS.clock.setHour(S.GT, 9); S.expRegisterBell(); const D = S.EXP.dungeons.get('bell'); const A = S.ADV.list.filter(o => !o.adv.crim); const a = A[0], b = A[1];
    b.adv.town = a.adv.town; b.town = a.town; T.put(b, a.x + 1, a.y); a.adv.mode = 'town'; b.adv.mode = 'town'; const band0 = S.SF.count(a.pack, 'bandage'), s0 = T.seq();
    window.__X = { a, b, D }; S.expStart(D, a, b, 2); const P = D.party; let shopped = 0; const started = T.ev('ExpeditionStarted', s0).length;
    const t = T.run(900, () => { if (!shopped && P.phase === 'travel') shopped = S.SF.count(a.pack, 'bandage'); return P.phase === 'in'; });
    return { levels: D.levels.length, t, phase: P.phase, level: P.level, band0, shopped, started, inBell: S.levelAt(Math.floor(a.x), Math.floor(a.y)) } }""")
  check(r['levels'] == 3 and r['started'] == 1, 'the Sunken Bell registers its three levels; two adventurers set out (an event)', r)
  check(r['shopped'] > r['band0'], f"they buy extra supplies first ({r['band0']} → {r['shopped']} bandages)", r)
  check(r['phase'] == 'in' and r['inBell'] >= 1, f"they travel there and go down into it ({r['t']} s)", r)
  r = J(pg, """() => { const S = __SF, T = __T, X = window.__X, P = X.D.party; /* the trip's kills count from the dungeon door here: whatever the pair killed on the road (it depends on the dice) must not fill the trip, or 'enough for one trip' wins over the hurt rule this check is about */
    for (const o of [X.a, X.b]) if (o.adv.exp) o.adv.exp.kills0 = o.adv.rec.kills; const k0 = P.kills = 0; T.run(240, () => P.kills > k0); const killed = P.kills;
    for (const o of [X.a, X.b]) { const d = S.SF.count(o.pack, 'draught'); if (d) S.SF.removeQty(o.pack, 'draught', d); } X.b.hp = Math.round(X.b.max * .3); X.b.adv.thinkAt = 0; X.a.adv.thinkAt = 0;
    T.run(30, () => P.phase === 'home'); const why = P.why, ph = P.phase; const t = T.run(1500, () => !S.EXP.parties.includes(P));
    return { killed, ph, why, t, ended: !S.EXP.parties.includes(P), aTown: X.a.adv.mode, resting: X.D.restUntil > S.GT, trips: X.D.trips, exp: !!X.a.adv.exp } }""")
  check(r['killed'] >= 1, f"inside they fight ({r['killed']} kills so far)", r)
  check(r['ph'] == 'home' and 'hurt' in r['why'], f"one badly hurt with no draught: they retreat (\"{r['why']}\")", r)
  check(r['ended'] and not r['exp'] and r['resting'] and r['trips'] == 1, f"back in town the expedition ends ({r['t']} s); the Bell rests before the next party", r)
  r = J(pg, """() => { const S = __SF; S.save(); const sv = JSON.parse(localStorage.getItem('shardfall.save.v1')); return (sv.life.exp || []).find(x => x.k === 'bell') || null }""")
  cont(pg); J(pg, HELP)
  r2 = J(pg, """() => { const S = __SF; S.expTick(); const D = S.EXP.dungeons.get('bell'); return { rest: D ? Math.round(D.restUntil - S.GT) : null, trips: D ? D.trips : null } }""")
  check(r and r['trips'] == 1 and r2['trips'] == 1 and r2['rest'] > 0, 'saved and loaded: the Bell still rests and remembers the trip', {'save': r, 'load': r2})
  r = J(pg, "() => { const S = __SF; return [S.recDev(), S.mktDev(), S.expDev()] }")
  check(all(isinstance(x, str) and len(x) > 20 for x in r), 'the developer panel lines for recovery, the market and expeditions', r)
  check(not errs, 'no page errors (expedition, reload)', errs[:5])
  ctx.close()

  # 6. switched off: fixed prices
  ctx, pg, errs = page(b, '?mkt=off&tiers=off'); new_char(pg); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T, n = T.keeper('smith'); let ok = 0; for (let i = 0; i < 10; i++) if (S.mktBuy(n, 'sword', 1, 1e6).ok) ok++; return { ok, price: S.mktPriceOf(n, 'sword'), base: S.SF.PRICES.sword, left: S.mktLeft(n, 'sword') } }""")
  check(r['ok'] == 10 and r['price'] == r['base'] and r['left'] == '', '?mkt=off: endless shelves at the fixed prices, as before', r)
  ctx.close(); b.close()
print('phase 7c:', 'all passed' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
