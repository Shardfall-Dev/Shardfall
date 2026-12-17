# v0.61.3 regression checks in the built game (Playwright + Chrome) for the eight bugs of the v0.46 audit (main f327470):
#  1 an old tab cannot delete the character another tab created (with and without the storage event)
#  2 a load that fails inside boot keeps the last good backup, shows the recovery screen, and Restore and Export work
#  3 dug treasure chests come back on reload: a partly looted one with its items and relock time, unopened ones with their traps
#  4 offline teachers: Harl's Lessons tab, a Quay warden and Master Vey each teach from a real Learn button
#  5 Tobin keeps his real cargo through a reload mid-leg, and goes back for goods he abandoned when the save came right after
#  6 an adventurer's two bodies both come back with their items and decay times; a save with one body still loads
#  7 Eat in the item popup and the context menu eats the stack that was chosen, the hotbar still eats clean food first
#  8 the Sell tab shows exactly the gold the sale pays, for a fresh and a worn pickaxe
#  9 SF-QA-010: potion cooldowns and the consumable gap survive autosave, manual save and reload, and expire exactly; older or damaged saves load
# usage: python3 tests/stability-smoke/fixes.py Shardfall_v0.61.3.html [chrome]
import json, os, sys
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
URL = 'file://' + f; fails = 0
def check(cond, msg, info=None):
  global fails
  if cond: print('ok  ', msg)
  else: fails += 1; print('FAIL', msg, json.dumps(info)[:900] if info is not None else '')
J = lambda pg, js, arg=None: pg.evaluate(js, arg)
KEY = 'shardfall.save.v1'
def new_page(ctx, errs, q=''):
  pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
  pg.goto(URL + q); pg.wait_for_selector('#cc'); return pg
def make(pg, name, replace=True):
  pg.evaluate("o => __CC.quick(o)", {'name': name, 'template': 'advanced', 'stats': [35, 10, 35], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]], 'replace': replace})
  pg.wait_for_function('window.__SF && __SF.P')
def cont(pg, q=''):
  pg.goto(URL + q); pg.wait_for_selector('[data-c=cont]', timeout=10000); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P')
RUN = "(sec) => { const S = __SF; for (let i = 0, n = Math.round(sec / .05); i < n; i++) S.update(.05); }"

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])

  # ---- 1. an old tab cannot delete the current character
  ctx = b.new_context(viewport={'width': 1280, 'height': 720}); errs = []
  A = new_page(ctx, errs); J(A, 'localStorage.clear()'); A.reload(); A.wait_for_selector('[data-c=new]'); make(A, 'Aster')
  B = new_page(ctx, errs); make(B, 'Birch'); A.wait_for_timeout(300)
  birch = J(B, f"() => localStorage.getItem('{KEY}')")
  r = J(A, f"() => {{ const S = __SF; S.ACT.wipe2(); return {{ locked: S.saveLocked, kept: localStorage.getItem('{KEY}') }}; }}")
  check(r['locked'] and r['kept'] == birch, 'tab A, already stopped by the storage event, refuses to delete Birch', r['locked'])
  check(J(B, '__SF.save()') is True, 'Birch\'s tab keeps saving after the refused delete')
  A.close(); cont(B); check(J(B, '__SF.P.name') == 'Birch', 'Birch reloads')
  # tab A misses the storage event: modelled in a second browser profile (no events cross it) whose stored save is replaced behind its back
  ctx2 = b.new_context(viewport={'width': 1280, 'height': 720}); A2 = new_page(ctx2, errs); J(A2, 'localStorage.clear()'); A2.reload(); A2.wait_for_selector('[data-c=new]'); make(A2, 'Aster')
  J(A2, f"(v) => localStorage.setItem('{KEY}', v)", birch)
  r = J(A2, f"() => {{ const S = __SF, before = S.saveLocked; S.ACT.wipe2(); return {{ before, locked: S.saveLocked, kept: localStorage.getItem('{KEY}') }}; }}")
  check(not r['before'] and r['kept'] == birch and r['locked'], 'a tab that missed the storage event still refuses to delete the character stored since, and stops saving', r['before'])
  A2.reload(); A2.wait_for_selector('[data-c=cont]'); A2.click('[data-c=cont]'); A2.wait_for_function('window.__SF && __SF.P')
  check(J(A2, '__SF.P.name') == 'Birch' and J(A2, '__SF.save()') is True, 'there Birch still loads and saves'); ctx2.close()
  # the tab that does own the save can still delete it
  B.on('dialog', lambda d: d.accept()); J(B, '__SF.save()'); B.evaluate('() => { __SF.ACT.wipe2(); }'); B.wait_for_selector('[data-c=new]', timeout=10000)
  check(J(B, f"() => localStorage.getItem('{KEY}')") is None, 'the owning tab deletes its own character as before')
  check(not [e for e in errs if 'save could not' not in e], 'no page errors in the two-tab run', errs[:5]); ctx.close()

  # ---- 2. a failed load keeps the last good backup; recovery, Restore and Export work
  ctx = b.new_context(viewport={'width': 1280, 'height': 720}, accept_downloads=True); errs = []
  pg = new_page(ctx, errs); J(pg, 'localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]'); make(pg, 'Good'); J(pg, '__SF.save()')
  cont(pg); good = J(pg, f"() => localStorage.getItem('{KEY}.lastgood')"); raw = J(pg, f"() => {{ __SF.save(); return localStorage.getItem('{KEY}'); }}")
  o = json.loads(raw); o['piles'] = {'x': 1}; bad = json.dumps(o)
  pg.goto(URL); pg.wait_for_selector('#cc'); J(pg, f"(v) => localStorage.setItem('{KEY}', v)", bad); pg.reload(); pg.wait_for_selector('[data-c=cont]')
  pg.click('[data-c=cont]'); pg.wait_for_selector('#ccrecover', timeout=15000)
  st = J(pg, f"""() => ({{ P: !!(window.__SF && __SF.P), last: localStorage.getItem('{KEY}.lastgood'), kept: localStorage.getItem('{KEY}'), cont: !!document.querySelector('[data-c=cont]'),
    restore: !!document.querySelector('[data-c=restore]'), exp: !!document.querySelector('[data-c=export]'), text: document.querySelector('#ccrecover').innerText }})""")
  check(not st['P'] and st['last'] == good and st['kept'] == bad and not st['cont'] and st['restore'] and st['exp'], 'a save that fails in world restoration: recovery screen, no player, stored save and last good backup untouched', [st['P'], st['last'] == good, st['kept'] == bad, st['text'][:200]])
  with pg.expect_download() as dl: pg.click('[data-c=export]')
  path = dl.value.path(); check(path and open(path).read() == bad, 'Export after the failure downloads the stored save')
  pg.click('[data-c=restore]'); pg.wait_for_selector('[data-c=cont]'); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P')
  check(J(pg, '__SF.P.name') == 'Good' and J(pg, f"() => localStorage.getItem('{KEY}.damaged')") == bad, 'Restore after the failure brings back the last good save and keeps the damaged one aside')
  check(not [e for e in errs if 'save could not' not in e], 'no page errors besides the reported load failure', errs[:5]); ctx.close()

  # the gameplay scenes run with the frame loop held (as the world suites do): the world moves only when a check steps it, so nothing
  # (an adventurer's ghost beside a healer, say) changes between a save, the reload and the check
  ctx = b.new_context(viewport={'width': 1280, 'height': 720}); errs = []
  ctx.add_init_script("window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }")
  pg = new_page(ctx, errs, '?tiers=off'); J(pg, 'localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]'); make(pg, 'Tess')

  # ---- 3. dug treasure chests through a reload
  r = J(pg, """() => { const S = __SF, P = S.P, SF = S.SF, out = [];
    const spots = []; for (let dx = 3; dx < 400 && spots.length < 3; dx++) { const x = Math.floor(P.x) + dx, y = Math.floor(P.y) + 2; if (S.canStand(P, x + .5, y + .5) && !S.CHESTS.has(y * 2620 + x) && !S.tmapFault(x, y)) { spots.push([x, y]); dx += 2; } }   // QA-026: a map never points into town, a doorway or a house
    for (const [i, [x, y]] of spots.entries()) { const m = S.newTreasureMap(i + 1); m.tx = x; m.ty = y; m.decoded = true; S.treasureUp(m); }
    for (const e of S.ents.slice()) if (e.kind === 'mon' && e.target === P) S.rmEnt(e);   // the guardians: not under test
    const ks = spots.map(([x, y]) => y * 2620 + x), [c1, c2, c3] = ks.map(k => S.CHESTS.get(k));
    c1.open = true; c1.refill = S.GT + 500; c1.cont = SF.newContainer('chest'); c1.cont.items.push(SF.newItem('bandage', 4), SF.newItem('ironbar', 2));   // what was left after looting
    c2.trapSeen = true; c3.trap = 0;   // one found, one disarmed
    const row = k => { const c = S.CHESTS.get(k); return { lvl: c.treasure, open: c.open, trap: c.trap, seen: c.trapSeen, items: c.cont ? c.cont.items.map(i => i.uid).sort((a, b) => a - b) : null }; };
    S.save(); return { ks, rows: ks.map(row), left: c1.refill - S.GT }; }""")
  cont(pg, '?tiers=off')
  r2 = J(pg, """(ks) => { const S = __SF; return { rows: ks.map(k => { const c = S.CHESTS.get(k); return c ? { lvl: c.treasure, open: c.open, trap: c.trap, seen: c.trapSeen, items: c.cont ? c.cont.items.map(i => i.uid).sort((a, b) => a - b) : null } : null; }),
    left: S.CHESTS.get(ks[0]) && S.CHESTS.get(ks[0]).refill - S.GT, tiles: ks.map(k => S.tAt(k % 2620, Math.floor(k / 2620)) === S.T.CH) }; }""", r['ks'])
  check(len(r['ks']) == 3 and r2['rows'][0] == r['rows'][0] and 0 < r2['left'] <= r['left'] + .1, 'a partly looted treasure chest comes back open with the same items (uids) and its relock time', [r, r2])
  check(r2['rows'][1:] == r['rows'][1:] and r['rows'][1]['trap'] > 0 and all(r2['tiles']), 'two unopened treasure chests both come back, each with its own trap state', [r['rows'], r2['rows']])
  J(pg, f"() => {{ const S = __SF, c = S.CHESTS.get({r['ks'][0]}); c.refill = S.GT - 1; S.save(); }}"); cont(pg, '?tiers=off')
  check(J(pg, f"() => !__SF.CHESTS.has({r['ks'][0]})") and J(pg, f"() => __SF.CHESTS.has({r['ks'][1]})"), 'a treasure chest whose time ran out is gone after the reload; the unopened ones stay')

  # ---- 4. offline teachers: a real Learn button on each path
  def learn(kind, find, skill):
    return J(pg, """([find, skill, kind]) => { const S = __SF, P = S.P, SF = S.SF; const n = S.ents.find(new Function('e', 'return ' + find)); if (!n) return { none: true };
      P.ghost = false; P.x = n.x + 1; P.y = n.y; P._px = P.x; P._py = P.y; SF.addItem(P.pack, SF.newItem('gold', 500)); P.skills[skill].lock = 'raise'; const v0 = P.skills[skill].v;
      if (kind === 'shop') { P.talkTo = n; S.openPanel('shop'); S.ACT.tab({ t: 'learn' }); } else S.talk(n);
      const b = document.querySelector(`#panel [data-a=train][data-k=${skill}]`); if (!b) return { noButton: true, panel: S.PANEL, html: document.querySelector('#panel').innerText.slice(0, 300) };
      const logN = S.LOG.length; b.click(); const msgs = S.LOG.slice(logN).map(l => l.t || l.text || String(l));
      return { gained: P.skills[skill].v - v0, panel: S.PANEL, refused: msgs.some(m => /no longer at the counter/.test(m)), msgs }; }""", [find, skill, kind])
  r = learn('shop', "e.name && e.name.startsWith('Harl')", 'blacksmithy')
  check(r.get('gained', 0) > 0 and not r.get('refused'), 'Harl → Lessons → Blacksmithy teaches from the shop panel', r)
  r = learn('trainer', "e.role === 'guard' && e.name === 'Quay warden'", 'tactics')
  check(r.get('gained', 0) > 0 and not r.get('refused'), 'a Quay warden → Tactics teaches', r)
  r = learn('trainer', "e.role === 'trainer'", 'wrestling')
  check(r.get('gained', 0) > 0 and not r.get('refused'), 'Master Vey still teaches', r)
  r = J(pg, """() => { const S = __SF, P = S.P, n = S.ents.find(e => e.role === 'trainer'); S.talk(n); const b = document.querySelector('#panel [data-a=train]'); P.x += 8; P._px = P.x; const v0 = JSON.stringify(P.skills); b && b.click(); return { had: !!b, same: JSON.stringify(P.skills) === v0, panel: S.PANEL }; }""")
  check(r['had'] and r['same'] and r['panel'] != 'trainer', 'walking away still cancels the lesson (distance check kept)', r)

  # ---- 7. Eat consumes the chosen stack; the hotbar still prefers clean food
  def eat_via(how):
    return J(pg, """(how) => { const S = __SF, P = S.P, SF = S.SF; P.ghost = false; S.closePanel(); P.poison = null; P.pack.items = P.pack.items.filter(i => i.id !== 'cookedmeat');
      const clean = SF.newItem('cookedmeat', 1), bad = Object.assign(SF.newItem('cookedmeat', 1), { poison: 1 }); P.pack.items.push(clean, bad); P.pack.ver++; P.eatAt = 0; P.fedAt = 0;
      if (how === 'pop') { S.openPanel('bag'); window.openItemPop('pack:' + bad.uid); } else if (how === 'ctx') window.openCtx('pack:' + bad.uid, 100, 100);
      if (how === 'hotbar') S.eat('cookedmeat'); else { const b = document.querySelector((how === 'pop' ? '#ipop' : '#ctxm') + ' [data-a=useitem]'); if (!b) return { noButton: true }; b.click(); }
      const left = P.pack.items.filter(i => i.id === 'cookedmeat'); if (window.closeItemPop) window.closeItemPop(); return { cleanLeft: left.includes(clean), badLeft: left.includes(bad), poisoned: !!P.poison }; }""", how)
  r = eat_via('pop'); check(r.get('cleanLeft') and not r.get('badLeft'), 'Eat in the poisoned meat\'s popup eats the poisoned meat, not the clean one', r)
  r = eat_via('ctx'); check(r.get('cleanLeft') and not r.get('badLeft'), 'Eat in the context menu eats the stack it was opened on', r)
  r = eat_via('hotbar'); check(not r.get('cleanLeft') and r.get('badLeft'), 'the hotbar (no stack chosen) still eats clean food first', r)

  # ---- 8. the Sell tab shows what the sale pays
  r = J(pg, """() => { const S = __SF, P = S.P, SF = S.SF; const n = S.ents.find(e => e.name && e.name.startsWith('Harl')); P.x = n.x + 1; P.y = n.y; P._px = P.x; P._py = P.y; S.closePanel();
    const fresh = SF.newItem('pickaxe', 1), worn = Object.assign(SF.newItem('pickaxe', 1), { uses: 1 }); P.pack.items.push(fresh, worn); P.pack.ver++; P.talkTo = n; S.openPanel('shop'); S.ACT.tab({ t: 'sell' });
    const out = {}; for (const [k, it] of [['fresh', fresh], ['worn', worn]]) { const b = document.querySelector(`#panel [data-a=sell][data-u="${it.uid}"]`); if (!b) { out[k] = null; continue; }
      const shown = +b.closest('.row').querySelector('.v').textContent.match(/(\\d+) gp/)[1], g0 = SF.count(P.pack, 'gold'); b.click(); out[k] = { shown, paid: SF.count(P.pack, 'gold') - g0 }; S.ACT.tab({ t: 'sell' }); }
    return out; }""")
  check(r['fresh'] and r['fresh']['shown'] == r['fresh']['paid'], 'a fresh pickaxe: the offer shown equals the gold received', r)
  check(r['worn'] and r['worn']['shown'] == r['worn']['paid'] == 1, 'a pickaxe with 1 of 100 uses: shown 1 gp, paid 1 gp', r)

  # ---- 6. an adventurer's second body survives the reload
  r = J(pg, """() => { const S = __SF, SF = S.SF, e = S.ADV.list.find(a => !a.ghost && !a.gone); if (!e) return { none: true };
    S.damageActor(e, 99999, 'phys', null); S.advResurrect(e, 'test'); const it = SF.newItem('bandage', 7); SF.addItem(e.pack, it); e.pack.ver++; S.damageActor(e, 99999, 'phys', null);
    const bodies = S.ents.filter(c => c.advBody === e.actorId && !c.gone).map(c => ({ uids: c.cont.items.map(i => i.uid).sort((a, b) => a - b).join(','), left: Math.round(c.expires - S.GT) })).sort((a, b) => a.uids < b.uids ? -1 : 1);
    S.save(); return { id: e.actorId, bodies, item: it.uid }; }""")
  cont(pg, '?tiers=off')
  r2 = J(pg, """(id) => { const S = __SF; return S.ents.filter(c => c.advBody === id && !c.gone).map(c => ({ uids: c.cont.items.map(i => i.uid).sort((a, b) => a - b).join(','), left: Math.round(c.expires - S.GT) })).sort((a, b) => a.uids < b.uids ? -1 : 1); }""", r['id'])
  check(len(r['bodies']) == 2 and [x['uids'] for x in r2] == [x['uids'] for x in r['bodies']] and any(str(r['item']) in x['uids'].split(',') for x in r2) and all(abs(a['left'] - b['left']) <= 2 for a, b in zip(r['bodies'], r2)),
        'both of an adventurer\'s bodies come back with their items (the second body\'s new item too) and decay times', [r, r2])
  # a save written before v0.61.3 holds one body per adventurer
  raw = J(pg, f"() => {{ __SF.save(); return localStorage.getItem('{KEY}'); }}"); o = json.loads(raw)
  for a in o['adv']['list']:
    a.pop('bodies', None)
  pg.goto(URL + '?tiers=off'); pg.wait_for_selector('#cc'); J(pg, f"(v) => localStorage.setItem('{KEY}', v)", json.dumps(o)); cont(pg, '?tiers=off')
  n = J(pg, "(id) => __SF.ents.filter(c => c.advBody === id && !c.gone).length", r['id'])
  check(n == 1, 'an older save with one body per adventurer still loads that body', n)

  # ---- 5. Tobin's cargo through a reload
  J(pg, 'localStorage.clear()'); pg.goto(URL + '?tiers=off&amb=off'); pg.wait_for_selector('[data-c=new]'); make(pg, 'Tess')
  r = J(pg, """() => { const S = __SF, SF = S.SF, t = S.LIFE.trader, L = t.life; L.phase = 'travel'; L.dest = 'vespar'; L.cargo = ['pine', 'ore', 'hide', 'cloth', 'strap', 'ironbar'].map(id => SF.newItem(id, 3)); S.save(); return L.cargo.map(i => i.uid).sort((a, b) => a - b); }""")
  cont(pg, '?tiers=off&amb=off')
  r2 = J(pg, """() => { const S = __SF, t = S.LIFE.trader, L = t.life, before = L.cargo.map(i => i.uid).sort((a, b) => a - b); S.WS.clock.setHour(S.GT, 9); L.until = S.GT - 1; L.thinkAt = 0; L.waitFrom = S.GT - 1e6;
    for (let i = 0; i < 1200 && L.phase !== 'travel'; i++) S.update(.05); return { before, phase: L.phase, after: L.cargo.map(i => i.uid).sort((a, b) => a - b), gold: L.gold }; }""")
  check(r2['before'] == r and r2['phase'] == 'travel' and r2['after'] == r, 'saved mid-leg, Tobin sets out again with the same six goods (uids), none replaced', [r, r2])
  # saved just after he abandoned the cart: the pile keeps its link and he goes back for it
  r = J(pg, """() => { const S = __SF, SF = S.SF, t = S.LIFE.trader, L = t.life; S.WS.clock.setHour(S.GT, 10); L.phase = 'travel'; L.dest = 'vespar'; L.cargo = ['pine', 'ore', 'hide'].map(id => SF.newItem(id, 2));
    const cont = SF.newContainer('pile'); cont.items = L.cargo; L.cargo = []; cont.owner = t.actorId; const pile = S.addEnt({ kind: 'corpse', pile: true, cargo: t.actorId, name: "Tobin's cargo", x: t.x + 2, y: t.y, cont, expires: S.GT + 900 });
    L.lost = { pile, back: L.goal ? { x: L.goal.x, y: L.goal.y } : null }; S.save(); return pile.cont.items.map(i => i.uid).sort((a, b) => a - b); }""")
  cont(pg, '?tiers=off&amb=off')
  r2 = J(pg, """() => { const S = __SF, t = S.LIFE.trader, L = t.life, pile = S.ents.find(c => c.pile && c.cargo === t.actorId && !c.gone);
    const st = { pile: !!pile, name: pile && pile.name, linked: !!(L.lost && L.lost.pile === pile), owner: pile && pile.cont.owner === t.actorId, phase: L.phase, near: pile ? Math.hypot(t.x - pile.x, t.y - pile.y) : null };
    for (let i = 0; i < 1800 && !(L.cargo && L.cargo.length); i++) S.update(.05); return Object.assign(st, { back: (L.cargo || []).map(i => i.uid).sort((a, b) => a - b), gone: !pile || pile.gone }); }""")
  check(r2['pile'] and r2['name'] == "Tobin's cargo" and r2['linked'] and r2['owner'] and r2['phase'] == 'travel' and r2['near'] is not None and r2['near'] < 8, 'saved after the drop, the goods reload as Tobin\'s cargo, linked to him, with Tobin on the road beside them', r2)
  check(r2['back'] == r and r2['gone'], 'Tobin goes back for them: the same goods (uids) return to his cart', [r, r2])
  check(not [e for e in errs if 'save could not' not in e], 'no page errors in the gameplay runs', errs[:5]); ctx.close()

  # ---- 9. SF-QA-010: consumable cooldowns survive a reload
  ctx = b.new_context(viewport={'width': 1280, 'height': 720}); errs = []
  pg = new_page(ctx, errs); J(pg, 'localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]'); make(pg, 'Dram')
  DRINK = """() => { const S = __SF, P = S.P, SF = S.SF; SF.addItem(P.pack, SF.newItem('draught', 5)); P.hp = 5; P.hotbar[0] = { k: 'item', id: 'draught' }; P.hbPage = 0; const n0 = SF.count(P.pack, 'draught'); S.useSlot(0); return { n0, n: SF.count(P.pack, 'draught'), left: (P.cd && P.cd.heal || 0) - S.GT, gap: (P.consumeGap || 0) - S.GT }; }"""
  TRY = """() => { const S = __SF, P = S.P, SF = S.SF; P.hp = 5; P.hotbar[0] = { k: 'item', id: 'draught' }; P.hbPage = 0; const n0 = SF.count(P.pack, 'draught'); S.useSlot(0); return { drank: SF.count(P.pack, 'draught') < n0, left: Math.round(((P.cd && P.cd.heal) || 0) - S.GT), gap: Math.round(((P.consumeGap || 0) - S.GT) * 10) / 10, due: (P.cd && P.cd.heal) || 0, gt: S.GT }; }"""
  J(pg, RUN, 12); r = J(pg, DRINK); check(r['n'] == r['n0'] - 1 and abs(r['left'] - 16) < 1e-6, 'a healing draught is drunk and starts its 16 s cooldown', r)
  J(pg, RUN, 4)   # the autosave (every 15 s of game time) falls inside these 4 s; nothing calls save() by hand
  sv = json.loads(J(pg, f"() => localStorage.getItem('{KEY}')")); st = (sv['char'].get('consumeCd') or {}).get('heal'); sgt = sv.get('gt') or 0
  check(st is not None and 12 <= st < 16, 'the autosave wrote the draught cooldown as seconds left', st)
  # the reload restores the game clock to the save's (gt), so the cooldown must end exactly the saved seconds after it, however many
  # real-time frames the page ran before this check (a slow runner ran 4 s of them: judged by frames, the check failed by timing)
  cont(pg); r = J(pg, TRY); check(not r['drank'] and st is not None and r['gt'] >= sgt and abs(r['due'] - sgt - st) < .02 and r['due'] > r['gt'], 'after an autosave and reload, a second draught is refused with the seconds that were left', [r, st, sgt])
  J(pg, '__SF.save()'); st = json.loads(J(pg, f"() => localStorage.getItem('{KEY}')"))['char']['consumeCd'].get('heal')
  cont(pg); r = J(pg, TRY); check(not r['drank'] and st - 4 <= r['left'] <= st + .5, 'after a manual save and reload, the same cooldown keeps counting down', [r, st])
  # exact expiry, stepped inside one call so no real-time frame slips in
  r = J(pg, """() => { const S = __SF, P = S.P, SF = S.SF, step = s => { for (let i = 0, n = Math.round(s / .01); i < n; i++) S.update(.01); };
    const tryOne = () => { P.hp = 5; const n0 = SF.count(P.pack, 'draught'); S.useSlot(0); return SF.count(P.pack, 'draught') < n0; };
    step(P.cd.heal - S.GT - .05); const before = tryOne(); step(.1); const after = tryOne(); return { before, after, left: Math.round((P.cd.heal - S.GT) * 100) / 100 }; }""")
  check(r['before'] is False and r['after'] is True and abs(r['left'] - 16) < .02, 'refused 0.05 s before expiry, drunk 0.05 s after, and the cooldown starts over', r)
  # the shared gap: the 1.2 s gap after a draught is saved and refuses a stamina tonic straight after the reload
  r = J(pg, "() => { const S = __SF, P = S.P, SF = S.SF; SF.addItem(P.pack, SF.newItem('stamtonic', 1)); P.hotbar[1] = { k: 'item', id: 'stamtonic' }; P.consumeGap = S.GT + 1.2; S.save(); return JSON.parse(localStorage.getItem('shardfall.save.v1')).char.consumeCd._gap; }")
  check(r == 1.2, 'the shared consumable gap is saved', r)
  # a reload easily takes more than 1.2 s of frames, so the gap is checked on the restored state right after load, before any frame of play
  r = J(pg, """() => { const S = __SF, raw = localStorage.getItem('shardfall.save.v1'), o = JSON.parse(raw), SF = S.SF, back = SF.consumeCdLoad(o.char.consumeCd, 0); return Math.round(back.gap * 10) / 10; }""")
  check(r == 1.2, 'and the loader restores it in full', r)
  # an older save without the field, and a damaged one, load and drink as before
  raw = J(pg, f"() => {{ __SF.save(); return localStorage.getItem('{KEY}'); }}"); o = json.loads(raw); o['char'].pop('consumeCd', None)
  pg.goto(URL); pg.wait_for_selector('#cc'); J(pg, f"(v) => localStorage.setItem('{KEY}', v)", json.dumps(o)); cont(pg); r = J(pg, TRY)
  check(r['drank'], 'a save without consumable timers (older builds) loads and the draught works at once', r)
  o['char']['consumeCd'] = {'heal': 'broken', 'mana': -4, 'bogus': 7, '_gap': 1e9}
  pg.goto(URL); pg.wait_for_selector('#cc'); J(pg, f"(v) => localStorage.setItem('{KEY}', v)", json.dumps(o)); cont(pg); r = J(pg, TRY)
  check(r['drank'] is False and r['gap'] <= 1.2, 'a damaged timer field loads; a huge gap is clamped to 1.2 s', r)
  J(pg, RUN, 1.3); r = J(pg, TRY); check(r['drank'], 'and the draught works once that short gap is over', r)
  # death: cooldowns still run out while a ghost, and the ghost reloads with them
  J(pg, "() => { const S = __SF; S.P.cd = S.P.cd || {}; S.P.cd.heal = S.GT + 16; S.damagePlayer(9999, null, 'phys'); S.save(); }"); cont(pg)
  r = J(pg, "() => { const S = __SF; return { ghost: !!S.P.ghost, left: Math.round(((S.P.cd && S.P.cd.heal) || S.GT) - S.GT) }; }"); check(r['ghost'] and 12 <= r['left'] <= 16, 'a ghost reloads with its potion cooldown', r)
  check(not [e for e in errs if 'save could not' not in e], 'no page errors in the cooldown runs', errs[:5]); ctx.close()
  b.close()
print(fails and f'{fails} FAILED' or 'ALL PASS'); sys.exit(1 if fails else 0)
