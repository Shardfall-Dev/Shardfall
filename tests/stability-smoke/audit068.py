# v0.68.1 regression checks in the built game (Playwright + Chrome) for the two v0.68 audits (main 3270e01).
# Batch 1 (combat, input):
#  1 Halberd opening is tracked per attacker and per defender (A -> B -> A inside 10 s: true, true, false; A again after 10 s: true)
#  2 the Bellkeeper's blast strikes a provoked creature at its centre, each victim once, nobody outside the radius
#  3 a rooted pet holds still (also on the long catch-up), a slowed pet covers 75 % of the distance, both recover on expiry,
#    a rooted pet still bites what is already in reach
#  4 Map bound to Z: Z opens and closes the map, the old M and other gameplay keys do nothing on the map
#  5 Tab toggles war once per physical press (key repeat and a repeated keydown before keyup change nothing); the key help
#    names Tab as War/Peace and shows the real Next target key, also after rebinding
# Batch 2 (single player):
#  6 a poisoned pet takes its four ticks on schedule and does not heal meanwhile; Veterinary cures it; a lethal tick kills it once;
#    a wild creature's poison is unchanged
#  7 the Sunken Bell stairs take only pets following you close by (both directions); a staying pet, near or far, stays put
#  8 crafting odds render 0 %, 10 %, 40 %, 100 % and 12.5 % correctly (success and exceptional)
#  9 an inscription whose blank scroll is dropped mid-attempt costs no mana; a success and a failed roll cost exactly the spell's mana
# 10 Remove Trap through Interact and through the skill button: the same 50 / 50 requirement and the same 10 s cooldown, same snare
# 11 a snare kit dropped while setting the snare: no snare, no placement sound; normal placement and cancelling still work
# 12 vendor purchases are checked after payment: fits only once the coins are paid, really too heavy, not enough gold
# usage: python3 tests/stability-smoke/audit068.py Shardfall_v0.68.1.html [chrome]
import json, os, sys
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
URL = 'file://' + f; fails = 0
def check(cond, msg, info=None):
  global fails
  if cond: print('ok  ', msg)
  else: fails += 1; print('FAIL', msg, json.dumps(info)[:900] if info is not None else '')
J = lambda pg, js, arg=None: pg.evaluate(js, arg)

# shared page helpers: RUN steps the real update loop; PET makes a tamed pet the way taming does; HOME clears the stage around the player
HELP = r"""
window.RUN = sec => { for (let i = 0, n = Math.round(sec / .05); i < n; i++) __SF.update(.05); };
window.PET = (type, dx, dy) => { const S = __SF, m = S.spawnMon(type, dx, dy); m.kind = 'pet'; m.order = 'follow'; m.slots = 1; m.loyal = 100; m.fedAt = S.GT; m.name = 'your ' + S.MON[type].n;
  m.state = ''; m.target = null; m.sp = null; m.home = null; S.simAdopt(m); m.hp = m.max = 100; return m; };
window.CLEAR = () => { const S = __SF; for (const e of S.ents.slice()) if (e !== S.P && (e.kind === 'mon' || e.kind === 'pet' || e.kind === 'corpse')) S.rmEnt(e); const P = S.P; P.task = null; P.batch = null; P.cdA = {}; P.poison = null; P.hp = S.SF.maxHp(P); };
// SPY(fn): records each hit roll as [attacker rating, defender rating] (the real roll still decides; SF.hitChance is the one
// call every strike makes), so the victims of a blast can be told apart by their defence ratings
window.SPY = fn => { const SF = __SF.SF, inner = SF.hitChance, seen = []; SF.hitChance = (a, d) => { seen.push([a, d]); return inner(a, d); }; try { fn(); } finally { SF.hitChance = inner; } return seen; };
window.AT = (x, y) => { const P = __SF.P; P.x = x; P.y = y; };
"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 1280, 'height': 720}); errs = []
  ctx.add_init_script("window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }")
  pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
  pg.goto(URL + '?tiers=off&adv=off&crim=off&amb=off'); pg.wait_for_selector('#cc'); J(pg, 'localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
  J(pg, "o => __CC.quick(o)", {'name': 'Audit', 'template': 'advanced', 'stats': [35, 10, 35], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]], 'replace': True})
  pg.wait_for_function('window.__SF && __SF.P'); J(pg, HELP)
  # a quiet spot in the open marsh, away from the town and its people
  J(pg, "() => { const S = __SF; CLEAR(); AT(200.5, 300.5); for (let r = 0; r < 30 && !S.canStand(S.P, S.P.x, S.P.y); r++) AT(200.5 + r, 300.5); S.P.hp = S.SF.maxHp(S.P); }")

  # ---- 1. Halberd opening per attacker and per defender
  r = J(pg, """() => { const S = __SF, SF = S.SF, P = S.P; CLEAR();
    P.equip.weapon = SF.newItem('glaive', 1, { cond: 100, maxc: 100, omax: 100 }); S.weaponChanged && S.weaponChanged();
    const a = S.spawnMon('orc', 1, 0), b2 = S.spawnMon('orc', -1, 0); for (const m of [a, b2]) { m.hp = m.max = 1e6; m.pacified = S.GT + 1e4; }
    const seen = [], inner = SF.PROC.innateMul; SF.PROC.innateMul = (w, o) => { seen.push(o.opening); return inner(w, o); };
    try { S.applyBlow(S.fighter(P), a); __SF.skipGT(1); S.applyBlow(S.fighter(P), b2); __SF.skipGT(1); S.applyBlow(S.fighter(P), a);
      __SF.skipGT(5); S.applyBlow(S.fighter(P), b2); __SF.skipGT(5.2); S.applyBlow(S.fighter(P), a); }
    finally { SF.PROC.innateMul = inner; }
    return { seen, inn: SF.WEAPONS.glaive.inn.opening }; }""")
  check(r['seen'][:3] == [True, True, False], 'Halberd: landed hits A -> B -> A inside ten seconds give opening true, true, false', r)
  check(r['seen'][3:] == [False, True] and r['inn'] > 0, 'B hit again 6 s later is no opening; A after 10.2 s without a hit on A is an opening again', r)

  # ---- 2. the Bellkeeper's blast
  r = J(pg, """() => { const S = __SF, P = S.P; CLEAR(); const bk = S.spawnMon('bellkeeper', 2, 0), orc = S.spawnMon('orc', 2.4, 0), far = S.spawnMon(['hound', 'spider', 'skeleton', 'giant_spider', 'boar'].find(k => S.MON[k] && S.fighter({ kind: 'mon', type: k, hp: 1 }).def !== S.fighter(orc).def && S.fighter({ kind: 'mon', type: k, hp: 1 }).def !== S.fighter(P).def), 8, 0);
    for (const m of [bk, orc, far]) { m.hp = m.max = 1e6; m.pacified = S.GT + 1e4; } orc.x = bk.x; orc.y = bk.y + .3; P.hp = 1e5;   // the player survives three blasts
    const def = v => S.fighter(v).def, name = d => d === def(P) ? 'player' : d === def(orc) ? 'orc' : d === def(far) ? 'far' : 'other', out = {};
    out.distinct = new Set([def(P), def(orc), def(far)]).size === 3;
    out.provoked = SPY(() => { bk.mode = 'aoe'; S.monStrike(bk, orc); }).map(x => name(x[1]));
    out.player = SPY(() => { bk.mode = 'aoe'; S.monStrike(bk, P); }).map(x => name(x[1]));
    out.outside = SPY(() => { bk.mode = 'aoe'; S.monStrike(bk, far); }).map(x => name(x[1]));
    out.dist = Math.hypot(P.x - bk.x, P.y - bk.y); out.r = S.MON.bellkeeper.aoe; out.orcHurt = orc.hp < 1e6 || null; CLEAR(); return out; }""")
  check(r['distinct'] and sorted(r['provoked']) == ['orc', 'player'], 'the blast at a provoked orc strikes the orc at its centre and the player in range, each once', r)
  check(r['player'] == ['player'], 'with the player as its target (already a victim) the player is struck once', r)
  check(r['outside'] == ['player'], 'a target outside the radius is not struck; the player in range still is', r)

  # ---- 3. pet root and slow
  r = J(pg, """() => { const S = __SF, P = S.P; CLEAR(); const pet = PET('hound', -10, 0), out = {};
    const start = () => { pet.x = P.x - 10; pet.y = P.y; pet.rooted = 0; pet.slowUntil = 0; };
    start(); pet.rooted = S.GT + 5; const x0 = pet.x; RUN(1); out.rooted = Math.abs(pet.x - x0);
    pet.x = P.x - 30; const x1 = pet.x; RUN(.5); out.rootedFar = Math.abs(pet.x - x1);
    start(); RUN(.5); out.normal = pet.x - (P.x - 10);
    start(); pet.slowUntil = S.GT + 5; RUN(.5); out.slowed = pet.x - (P.x - 10);
    start(); pet.rooted = S.GT + .5; RUN(.5); RUN(.5); out.afterRoot = pet.x - (P.x - 10);
    start(); pet.slowUntil = S.GT + .01; RUN(.5); out.afterSlow = pet.x - (P.x - 10);
    pet.x = P.x - 30; pet.y = P.y; RUN(.05); out.catchUp = Math.hypot(pet.x - P.x, pet.y - P.y);
    const orc = S.spawnMon('orc', 0, 0); orc.x = pet.x + .8; orc.y = pet.y; orc.hp = orc.max = 1e6; orc.pacified = S.GT + 1e4;
    pet.order = 'attack'; pet.tgt = orc; pet.ready = 0; pet.rooted = S.GT + 5; const bx = pet.x, pa = S.fighter(pet).atk, od = S.fighter(orc).def;
    out.bites = SPY(() => RUN(2)).filter(([a, d]) => a === pa && d === od).length; out.attackMoved = Math.abs(pet.x - bx); return out; }""")
  check(r['rooted'] == 0 and r['rootedFar'] == 0, 'a rooted pet holds position while you walk off, also beyond the 24 m catch-up', r)
  check(r['normal'] > 0 and abs(r['slowed'] / r['normal'] - .75) < .02, 'a slowed pet covers 75 % of the normal distance', r)
  check(abs(r['afterRoot'] - r['normal']) <= r['normal'] / 10 + .01 and abs(r['afterSlow'] - r['normal']) <= r['normal'] / 10 + .01, 'after the root or the slow runs out the pet follows at full speed again', r)
  check(r['catchUp'] < 2, 'with no root or slow the long-distance catch-up still brings the pet to you', r)
  check(r['bites'] >= 1 and r['attackMoved'] == 0, 'a rooted pet still bites a target already in reach, without moving', r)

  # ---- 4. a rebound map key
  J(pg, "() => { const S = __SF; S.closePanel(); S.closeScreen(); S.KB.cache = {}; }")
  pg.keyboard.press('m'); r1 = J(pg, '__SF.SCREEN'); pg.keyboard.press('m'); r2 = J(pg, '__SF.SCREEN')
  check(r1 == 'map' and r2 is None, 'default M opens and closes the map', [r1, r2])
  J(pg, "() => __SF.kbAssign('ui:map', 'z', true)")
  pg.keyboard.press('z'); a1 = J(pg, '__SF.SCREEN'); pg.keyboard.press('m'); a2 = J(pg, '__SF.SCREEN'); pg.keyboard.press('c'); a3 = J(pg, "() => [__SF.SCREEN, __SF.PANEL_K, !document.querySelector('#eqwin') || document.querySelector('#eqwin').hidden]")
  pg.keyboard.press('z'); a4 = J(pg, '__SF.SCREEN')
  check(a1 == 'map' and a4 is None, 'Map bound to Z: Z opens the map and Z closes it', [a1, a4])
  check(a2 == 'map' and a3[0] == 'map', 'on the map the old M and the Character key do nothing', [a2, a3])
  J(pg, "() => __SF.kbAssign('ui:bag', 'm', true)"); pg.keyboard.press('z'); pg.keyboard.press('m'); a5 = J(pg, "() => [__SF.SCREEN, __SF.PANEL_K]"); pg.keyboard.press('z')
  check(a5[0] == 'map', 'M bound to the backpack does not close the map either', a5)
  J(pg, "() => { __SF.KB.cache = {}; __SF.closePanel(); __SF.closeScreen(); }")

  # ---- 5. held Tab and the key help
  J(pg, "() => { __SF.setWar(false); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
  pg.keyboard.down('Tab'); t1 = J(pg, '!!__SF.warOf(__SF.P)'); pg.keyboard.down('Tab'); t2 = J(pg, '!!__SF.warOf(__SF.P)')
  J(pg, "() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))"); t3 = J(pg, '!!__SF.warOf(__SF.P)')
  pg.keyboard.up('Tab'); pg.keyboard.press('Tab'); t4 = J(pg, '!!__SF.warOf(__SF.P)')
  check([t1, t2, t3, t4] == [True, True, True, False], 'Tab: one toggle per physical press; key repeat and a second keydown before keyup leave war mode on; the next press toggles it off', [t1, t2, t3, t4])
  h1 = J(pg, "() => keysPanel()[1]"); J(pg, "() => __SF.kbAssign('act:cycle', 'x', true)"); h2 = J(pg, "() => keysPanel()[1]"); J(pg, "() => { __SF.KB.cache = {}; }")
  check('Tab switches War/Peace' in h1 and 'Tab targets' not in h1 and 'Next target: Q' in h1, 'the key help names Tab as War/Peace and shows Next target on Q', h1[:400])
  check('Next target: X' in h2, 'after rebinding Next target to X the help shows X', h2[:400])

  # ---- 6. pet poison
  r = J(pg, """() => { const S = __SF, SF = S.SF, P = S.P; CLEAR(); const pet = PET('hound', 1, 0), out = {};
    applyPoison(pet, 4); out.ticks0 = pet.poison.ticks; const h0 = pet.hp; RUN(1); out.after1 = [pet.hp, pet.poison && pet.poison.ticks];
    RUN(7.1); out.mid = [h0 - pet.hp, pet.poison]; RUN(1.9); out.end = [h0 - pet.hp, pet.poison]; out.tick = SF.POISON[4]; out.gap = SF.POISON_GAP; out.n = SF.POISON_TICKS;
    // a wild orc: poison as before
    const orc = S.spawnMon('orc', 6, 0); orc.hp = orc.max = 500; orc.pacified = S.GT + 1e4; applyPoison(orc, 1); const o0 = orc.hp; RUN(10.05); out.wild = [o0 - orc.hp, orc.poison, SF.POISON[1]];
    return out; }""")
  check(r['after1'][0] == 100 and r['after1'][1] == r['n'], 'one second in: no tick yet and no healing on top of the poison', r)
  check(abs(r['mid'][0] - r['tick'] * r['n']) < .1 and r['mid'][1] is None, f"after {r['gap'] * r['n']} s the pet has taken all {r['n']} tier-4 ticks and the poison has expired", r)
  check(r['end'][0] < r['tick'] * r['n'] and r['end'][0] > r['tick'] * r['n'] - 2, 'once the poison is gone it heals again as before', r)
  check(r['wild'][0] == r['wild'][2] * r['n'] and r['wild'][1] is None, 'a wild creature still takes its poison as before', r)
  r = J(pg, """() => { const S = __SF, SF = S.SF, P = S.P; CLEAR(); const pet = PET('hound', 1, 0), out = {};
    P.skills.veterinary.v = 1000; P.skills.animallore.v = 1000; SF.addItem(P.pack, SF.newItem('bandage', 5));
    applyPoison(pet, 4); RUN(2.05); out.hurt = pet.hp; S.setRng(() => .01); vetStart(pet); out.task = P.task && P.task.kind; RUN(SF.VET.time + .1); S.setRng(null);
    out.cured = pet.poison ? 'still poisoned' : null; out.hp1 = pet.hp; RUN(4); out.hp2 = pet.hp;
    // a lethal tick: death once
    const p2 = PET('hound', -1, 0); p2.hp = 3; applyPoison(p2, 4); const id = S.aidOf(p2); let kills = 0; const off = S.WS.bus.on('ActorKilled', ev => { if (ev.actor === id) kills++; });
    let dead = 0; try { RUN(2.1); dead = p2.dead && p2.gone; RUN(4); } finally { off(); }
    out.kills = kills; out.dead = dead; out.inWorld = S.ents.includes(p2); out.diedLines = [...document.querySelectorAll('#log *')].filter(n => /has died/.test(n.textContent)).length; return out; }""")
  check(r['task'] == 'vet' and r['cured'] is None and r['hp2'] >= r['hp1'], 'Veterinary (100 / 100) cures the active poison: no more ticks afterwards', r)
  check(r['kills'] == 1 and r['dead'] and not r['inWorld'], 'a lethal poison tick kills the pet exactly once', r)

  # ---- 7. pets and the Sunken Bell stairs
  r = J(pg, """() => { const S = __SF, P = S.P; CLEAR(); const out = {};
    const quay = PET('hound', 0, 0); quay.x = 92.5; quay.y = 300.5; quay.order = 'stay';
    const st = S.STAIRS.find(s => S.tAt(s.x, s.y) === S.T.SD), up = S.STAIRS.find(s => S.tAt(s.x, s.y) === S.T.SU && Math.hypot(s.to.x - st.x, s.to.y - st.y) < 4);
    AT(st.x + .5, st.y + .5); const fol = PET('hound', 0, 1), stay = PET('hound', 1, 0); fol.x = P.x; fol.y = P.y + 1; stay.x = P.x + 1.2; stay.y = P.y; stay.order = 'stay';
    const sx = stay.x, sy = stay.y; __SF.skipGT(5); S.update(.05);
    out.down = { moved: Math.hypot(P.x - st.to.x, P.y - st.to.y) < 1, fol: Math.hypot(fol.x - P.x, fol.y - P.y), stay: [stay.x === sx && stay.y === sy, stay.order], quay: [quay.x, quay.y, quay.order] };
    // and back up: the follower comes along, a pet told to Stay at the landing stays there
    const land = PET('hound', 1, 0); land.x = P.x + 1; land.y = P.y; land.order = 'stay'; const lx = land.x, ly = land.y;
    AT(up.x + .5, up.y + .5); fol.x = P.x - .5; fol.y = P.y + .5; __SF.skipGT(5); S.update(.05);
    out.up = { moved: Math.hypot(P.x - up.to.x, P.y - up.to.y) < 1, fol: Math.hypot(fol.x - P.x, fol.y - P.y), land: [land.x === lx && land.y === ly, land.order], stay: [stay.x === sx && stay.y === sy], quay: [quay.x, quay.y] };
    return out; }""")
  check(r['down']['moved'] and r['down']['fol'] < 2, 'down the stairs: the following pet beside you comes along', r)
  check(r['down']['stay'] == [True, 'stay'] and r['down']['quay'] == [92.5, 300.5, 'stay'], 'down the stairs: a staying pet beside you and one left at Saltmarsh Quay stay where they are, still on Stay', r)
  check(r['up']['moved'] and r['up']['fol'] < 2 and r['up']['land'] == [True, 'stay'] and r['up']['stay'] == [True] and r['up']['quay'] == [92.5, 300.5], 'up the stairs: the follower comes along, the pet staying at the landing and the distant ones stay', r)

  # ---- 8. crafting odds
  r = J(pg, """() => { const S = __SF, SF = S.SF; CLEAR(); const rec = SF.RECIPES.find(x => SF.craftPlan(S.P, S.P.pack, x, x.defMat || null, x.defSec || null).quality) || SF.RECIPE.plate_chest, out = [];
    S.openCraft(rec.station || 'any'); const inner = SF.craftPlan; try { for (const v of [0, .1, .4, 1, .125]) { SF.craftPlan = (...a) => Object.assign(inner(...a), { chance: v, perExc: v, exc: v, sk: 100, effMin: 0, quality: true });
      const h = craftDetail(rec)[1], d = document.createElement('div'); d.innerHTML = h; const kv = [...d.querySelectorAll('.kv > span')].map(n => n.textContent);
      out.push({ head: d.querySelector('.tabs .note').textContent, succ: kv[kv.indexOf('Success') + 1], exc: kv[kv.indexOf('Exceptional') + 1] }); } }
    finally { SF.craftPlan = inner; S.closePanel(); }
    const real = inner(S.P, S.P.pack, rec, rec.defMat || null, rec.defSec || null); return { out, fmt: [0, .1, .4, 1, .125, .3333].map(S.pctText), real: [real.chance, S.pctText(real.chance)], rec: rec.id }; }""")
  want = ['0%', '10%', '40%', '100%', '12.5%']
  check([o['succ'] for o in r['out']] == want and [o['head'].split(' success')[0] for o in r['out']] == want, 'crafting detail: success reads 0%, 10%, 40%, 100%, 12.5% (40% no longer reads 4%)', r)
  check([o['exc'].split(' per attempt')[0] for o in r['out']] == want, 'crafting detail: exceptional odds read the same way', r['out'])
  check(r['fmt'] == want + ['33.33%'], 'the one formatter keeps up to two decimals and drops only fractional zeroes', r['fmt'])

  # ---- 9. inscription mana
  r = J(pg, """() => { const S = __SF, SF = S.SF, P = S.P; CLEAR(); const out = {}, rid = 'insc_magery_01', rec = SF.RECIPE[rid], mp = SF.MAGERY.SPELL[rec.insc].mp;
    P.skills.inscription.v = 1000; P.skills.magery.v = 1000;
    let book = P.pack.items.find(i => i.id === 'spellbook'); if (!book) { book = SF.newItem('spellbook', 1); SF.addItem(P.pack, book); } book.spells = [...new Set([...(book.spells || []), rec.insc])];
    const give = () => { for (const [id, q] of Object.entries(rec.inputs)) SF.addItem(P.pack, SF.newItem(id, q)); if (!SF.count(P.pack, 'scribepen')) SF.addItem(P.pack, SF.newItem('scribepen', 1, { cond: 100 })); };
    const T = SF.craftTime(rec) + .3, ctl = () => { P.mana = 5; RUN(T); return P.mana; };
    const tryOnce = (pre) => { give(); P.mana = 5; S.startCraft(rid, 1); const started = !!(P.task && P.task.kind === 'craft'); if (pre) pre(); RUN(T); return [started, P.mana]; };
    const base = ctl(); out.regen = base - 5; out.mp = mp;
    let [st, m] = tryOnce(() => { const sc = P.pack.items.find(i => i.id === 'blankscroll'); S.ACT.drop({ u: sc.uid }); }); out.reject = { started: st, cost: base - m, scrolls: SF.count(P.pack, 'blankscroll') };
    for (const k in rec.inputs) SF.removeQty(P.pack, k, SF.count(P.pack, k));
    S.setRng(() => .001); [st, m] = tryOnce(); S.setRng(null); out.success = { started: st, cost: +(base - m).toFixed(6), made: SF.count(P.pack, rec.out) };
    for (const k in rec.inputs) SF.removeQty(P.pack, k, SF.count(P.pack, k));
    S.setRng(() => .999); [st, m] = tryOnce(); S.setRng(null); out.fail = { started: st, cost: +(base - m).toFixed(6) };
    out.reject.cost = +out.reject.cost.toFixed(6); return out; }""")
  check(r['regen'] > 0, 'the control run regenerates mana (the checks subtract it)', r)
  check(r['reject']['started'] and r['reject']['cost'] == 0, 'an inscription whose blank scroll was dropped during preparation is refused and costs no mana', r)
  check(r['success']['started'] and r['success']['cost'] == r['mp'] and r['success']['made'] >= 1, f"a successful inscription costs exactly {r['mp']} mana", r)
  check(r['fail']['started'] and r['fail']['cost'] == r['mp'], f"a failed skill roll costs exactly {r['mp']} mana", r)

  # ---- 10. Remove Trap through both controls
  r = J(pg, """() => { const S = __SF, P = S.P; CLEAR(); const out = {};
    const snare = () => { S.TRAPS.length = 0; const t = { x: P.x + 1, y: P.y, owner: 'world', hidden: false, armedAt: 0, until: 0, diff: 40 }; S.TRAPS.push(t); return t; };
    const set = (lp, dh) => { P.skills.lockpicking.v = lp; P.skills.detectinghidden.v = dh; P.task = null; P.cdA = {}; };
    const viaInteract = () => { const t = snare(); P.task = null; S.interactExtra(); return [!!(P.task && P.task.kind === 'disarm'), !!(P.task && P.task.trap === t)]; };
    const viaButton = () => { const t = snare(); P.task = null; S.ABIL.untrap.fn(); return [!!(P.task && P.task.kind === 'disarm'), !!(P.task && P.task.trap === t)]; };
    set(0, 0); out.zero = [viaInteract(), viaButton()];
    set(499, 500); out.lp49 = [viaInteract(), viaButton()]; set(500, 499); out.dh49 = [viaInteract(), viaButton()];
    set(500, 500); out.atI = viaInteract(); out.cdB = viaButton(); set(500, 500); out.atB = viaButton(); out.cdI = viaInteract();
    __SF.skipGT(10.1); out.again = viaInteract(); P.task = null; return out; }""")
  no = [[False, False], [False, False]]
  check(r['zero'] == no, 'zero Lockpicking and Detecting Hidden: neither Interact nor the skill button starts disarming', r)
  check(r['lp49'] == no and r['dh49'] == no, '49.9 in either skill: refused through both controls', r)
  check(r['atI'] == [True, True] and r['atB'] == [True, True], 'at 50 / 50 both controls start disarming the chosen snare', r)
  check(r['cdB'] == [False, False] and r['cdI'] == [False, False] and r['again'] == [True, True], 'the 10 s cooldown is shared: after either control the other waits, then works again', r)

  # ---- 11. snare kits
  r = J(pg, """() => { const S = __SF, SF = S.SF, P = S.P; CLEAR(); S.TRAPS.length = 0; const out = {}, sounds = [], A = window.SFXA, inner = A.play; A.play = (k, ...a) => { sounds.push(k); return inner.call(A, k, ...a); };
    const kit = n => { SF.removeQty(P.pack, 'trapkit', SF.count(P.pack, 'trapkit')); if (n) SF.addItem(P.pack, SF.newItem('trapkit', n)); };
    const mine = () => S.TRAPS.filter(t => t.owner === 'P').length;
    try { kit(1); S.ABIL.trap.fn(); RUN(SF.TRAP.place + .2); out.placed = [mine(), SF.count(P.pack, 'trapkit'), sounds.filter(s => s === 'trap.set').length];
      S.TRAPS.length = 0; sounds.length = 0; AT(P.x + 6, P.y); kit(1); S.ABIL.trap.fn(); S.ACT.cancel(); RUN(SF.TRAP.place + .2); out.cancel = [mine(), SF.count(P.pack, 'trapkit'), sounds.filter(s => s === 'trap.set').length];
      S.TRAPS.length = 0; sounds.length = 0; kit(1); S.ABIL.trap.fn(); const started = !!(P.task && P.task.kind === 'trap'); const it = P.pack.items.find(i => i.id === 'trapkit'); S.ACT.drop({ u: it.uid });
      RUN(SF.TRAP.place + .2); out.lost = [started, mine(), SF.count(P.pack, 'trapkit'), sounds.filter(s => s === 'trap.set').length]; }
    finally { A.play = inner; } return out; }""")
  check(r['placed'] == [1, 0, 1], 'setting a snare with a kit: one snare, the kit used, the placement sound once', r)
  check(r['cancel'] == [0, 1, 0], 'cancelling while setting it: no snare and the kit kept', r)
  check(r['lost'] == [True, 0, 0, 0], 'dropping the last kit before the snare is set: no snare and no placement sound', r)

  # ---- 12. vendor purchases after payment
  r = J(pg, """() => { const S = __SF, SF = S.SF, P = S.P, EQ = S.EQ; CLEAR(); const out = {}; const gus = S.ents.find(e => e.kind === 'npc' && /^Gus/.test(e.name || ''));
    AT(gus.x + 1, gus.y); P.talkTo = gus; S.openPanel('shop'); const price = SF.PRICES.pickaxe, pk = SF.ITEMS.pickaxe.kg, gkg = SF.ITEMS.gold.kg;
    const reset = (gold, extraKg) => { P.pack.items = P.pack.items.filter(i => i.id !== 'gold' && i.id !== 'pickaxe' && i.id !== 'ironshard' && i.id !== 'ore'); if (gold) SF.addItem(P.pack, SF.newItem('gold', gold));
      const room = EQ.capFor(P).kg - SF.containerKg(P.pack); const ore = SF.ITEMS.ore.kg, n = Math.floor((room - extraKg) / ore); if (n > 0) SF.addItem(P.pack, SF.newItem('ore', n)); return EQ.capFor(P).kg - SF.containerKg(P.pack); };
    const snap = () => JSON.stringify(P.pack.items.map(i => [i.uid, i.id, i.qty]));
    // fits only after paying: free room is between (pickaxe - coins) and the pickaxe's own weight
    let room = reset(2000, pk); const extra = Math.floor((room - (pk - price * gkg / 2)) / gkg); if (extra > 0) SF.addItem(P.pack, SF.newItem('gold', extra)); room = EQ.capFor(P).kg - SF.containerKg(P.pack);   // coins top it up to within half the price's weight of a fit
    out.fit = { room: +room.toFixed(4), need: pk, paid: price * gkg }; const before = SF.count(P.pack, 'gold'); S.ACT.buy({ id: 'pickaxe', n: 1 });
    out.fit.bought = SF.count(P.pack, 'pickaxe'); out.fit.paid = before - SF.count(P.pack, 'gold'); out.fit.kg = +(SF.containerKg(P.pack)).toFixed(4); out.fit.cap = +EQ.capFor(P).kg.toFixed(4);
    // really too heavy
    room = reset(2000, pk / 3); let s0 = snap(); S.ACT.buy({ id: 'pickaxe', n: 1 }); out.heavy = { room: +room.toFixed(3), bought: SF.count(P.pack, 'pickaxe'), same: snap() === s0, gold: SF.count(P.pack, 'gold') };
    // not enough gold
    room = reset(price - 1, 20); s0 = snap(); S.ACT.buy({ id: 'pickaxe', n: 1 }); out.poor = { bought: SF.count(P.pack, 'pickaxe'), same: snap() === s0, gold: SF.count(P.pack, 'gold') };
    out.price = price; return out; }""")
  check(r['fit']['room'] < r['fit']['need'] and r['fit']['bought'] == 1 and r['fit']['paid'] == r['price'] and r['fit']['kg'] <= r['fit']['cap'] + 1e-9, 'a pickaxe that fits only once its price is paid is sold, paid in full and the pack ends within its limit', r['fit'])
  check(r['heavy']['bought'] == 0 and r['heavy']['same'] and r['heavy']['gold'] == 2000, 'a genuinely overweight purchase is refused with the coins and the pack exactly as they were', r['heavy'])
  check(r['poor']['bought'] == 0 and r['poor']['same'] and r['poor']['gold'] == r['price'] - 1, 'not enough gold: refused, nothing changes', r['poor'])

  check(not errs, 'no page errors', errs[:5])
  b.close()
print(f'\n{fails} FAILED' if fails else '\nALL PASS'); sys.exit(1 if fails else 0)
