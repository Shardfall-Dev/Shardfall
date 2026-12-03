# Delayed actions re-check their target when they land (QA SF-QA-027, SF-QA-028, SF-QA-029) in the real game (Playwright + Chrome):
#   python3 tests/delayed-smoke/run.py Shardfall_v0.114.html [/path/to/chrome]
# Remove Trap: a completion whose snare, chest or box is gone, already disarmed or out of reach changes nothing (no skill roll, no
# reward, no other trap removed or sprung). Carving: the blade still has to be in hand or pack when the carve lands. Repair: a
# completion whose item is gone, or whose kit or station is gone, burns no kit and rolls no skill; a real failed repair still
# uses the kit. Each stale case is reached through the normal Drop action or by the target leaving the world while the task runs.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:700]))
  if not c: fails.append(msg)

HELP = r"""() => { const S = __SF, P = S.P, SF = S.SF;
  const step = sec => { for (let i = 0, n = Math.round(sec / .05); i < n; i++) S.update(.05); };
  const calm = () => { for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'npc') { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); } };
  const rolls = {}; const chk = SF.SK.check; SF.SK.check = function (p, k) { rolls[k] = (rolls[k] || 0) + 1; return chk.apply(this, arguments); };
  let spot = null;
  for (let r = 4; r < 120 && !spot; r += 2) for (let a = 0; a < 16 && !spot; a += 1) { const x = Math.floor(P.x + Math.cos(a * Math.PI / 8) * r) + .5, y = Math.floor(P.y + Math.sin(a * Math.PI / 8) * r) + .5;
    if (!S.protAt(x, y) && S.canStand(P, x, y) && S.canStand(P, x + 1, y) && S.canStand(P, x - 1, y)) spot = [x, y]; }
  const home = () => { P.x = spot[0]; P.y = spot[1]; P.task = null; P.ghost = false; P.hp = SF.maxHp(P); P.cdA = {}; calm(); };
  for (const k of ['lockpicking', 'detectinghidden', 'removetrap', 'blacksmithy', 'carpentry', 'tinkering']) if (P.skills[k]) P.skills[k].v = 1000;
  window.__DT = { S, P, SF, step, home, calm, rolls: k => rolls[k] || 0, spot };
  return { spot: !!spot }; }"""
E = lambda pg, body: pg.evaluate('() => { const { S, P, SF, step, home, calm, rolls } = window.__DT, out = {}; ' + body + '; return out; }')

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'thief'}); pg.wait_for_timeout(1500)
  r = pg.evaluate(HELP); check(r['spot'], 'open ground for the scenarios', r)

  # ---- 027 Remove Trap ----
  SNARE = "const mkTrap = (dx) => { const t = { x: P.x + dx, y: P.y, owner: 'foe', hidden: false, armedAt: 0, until: S.GT + 999, diff: 40 }; S.TRAPS.push(t); return t; }; const shards = () => SF.count(P.pack, 'ironshard');"
  # 1. a snare is picked up by the world (sprung by a creature) while the player disarms it; another snare stands elsewhere
  r = E(pg, SNARE + """S.setRng(() => .3); home(); S.TRAPS.length = 0; const a = mkTrap(1), other = mkTrap(1.9); const s0 = shards(), r0 = rolls('removetrap');
    S.untrapUse(null, a); out.task = P.task && P.task.kind; S.TRAPS.splice(S.TRAPS.indexOf(a), 1);   // the first snare was sprung or expired
    P.task.t1 = S.GT; step(.1); out.other = S.TRAPS.includes(other); out.n = S.TRAPS.length; out.shards = shards() - s0; out.rolls = rolls('removetrap') - r0""")
  check(r['task'] == 'disarm', 'Remove Trap on a revealed snare starts a disarm task', r)
  check(r['other'] and r['n'] == 1 and r['shards'] == 0 and r['rolls'] == 0, 'a stale snare completion removes no other trap, grants no shard, rolls no skill', r)
  # 2. a valid disarm still works once; a repeated completion does nothing
  r = E(pg, SNARE + """S.setRng(() => .3); home(); S.TRAPS.length = 0; const a = mkTrap(1), other = mkTrap(1.9); const s0 = shards();
    S.untrapUse(null, a); const t = P.task; t.t1 = S.GT; step(.1); out.gone = !S.TRAPS.includes(a); out.other = S.TRAPS.includes(other); out.shards = shards() - s0;
    const r0 = rolls('removetrap'); S.TASKS.disarm(t); S.TASKS.disarm(t); out.again = { n: S.TRAPS.length, shards: shards() - s0, rolls: rolls('removetrap') - r0 }""")
  check(r['gone'] and r['other'] and r['shards'] == 1, 'a valid snare disarm removes that snare, keeps the other and grants one shard', r)
  check(r['again']['n'] == 1 and r['again']['shards'] == 1 and r['again']['rolls'] == 0, 'repeating the completion does nothing', r)
  # 3. a failed disarm whose snare is gone must not spring an unrelated trap or remove the last one
  r = E(pg, SNARE + """S.setRng(() => .01); home(); S.TRAPS.length = 0; const a = mkTrap(1), other = mkTrap(1.9); const hp0 = P.hp;
    S.untrapUse(null, a); const t = P.task; S.TRAPS.splice(S.TRAPS.indexOf(a), 1); P.skills.removetrap.v = 0; t.t1 = S.GT; step(.1); P.skills.removetrap.v = 1000;
    out.other = S.TRAPS.includes(other); out.hp = P.hp >= hp0""")
  check(r['other'] and r['hp'], 'a stale failed snare disarm removes and springs nothing', r)
  # 4. a chest disarmed by another route while the task ran, and a trap box dropped from the pack
  r = E(pg, """S.setRng(() => .3); home(); const c = [...S.CHESTS.values()].find(c => !c.treasure); const sx = P.x, sy = P.y; P.x = c.x + 1.5; P.y = c.y + .5; P.cdA = {}; calm();
    c.open = false; c.trap = 40; c.trapSeen = true; S.untrapUse(); out.task = P.task && P.task.kind; const t = P.task; c.trap = 0; c.trapSeen = false; const r0 = rolls('removetrap'); P.task.t1 = S.GT; step(.1);
    out.chestRolls = rolls('removetrap') - r0; P.x = sx; P.y = sy; home();
    const bx = SF.newItem('trapbox', 1, { cond: 100 }); bx.armed = true; bx.power = 20; SF.addItem(P.pack, bx); S.untrapUse(bx); out.btask = P.task && P.task.kind; P.cdA = {};
    S.ACT.drop({ u: bx.uid, ok: 1 }); out.boxOut = !SF.count(P.pack, 'trapbox'); const q0 = rolls('removetrap'); const hp0 = P.hp; P.task.t1 = S.GT; step(.1); out.boxRolls = rolls('removetrap') - q0; out.hp = P.hp >= hp0""")
  check(r['task'] == 'disarm' and r['chestRolls'] == 0, 'a chest whose trap is already gone rolls no skill when the old disarm lands', r)
  check(r['btask'] == 'disarm' and r['boxOut'] and r['boxRolls'] == 0 and r['hp'], 'a trap box dropped mid-disarm rolls no skill and springs nothing', r)
  # 5. the player is moved away (gate, teleport) before the completion
  r = E(pg, SNARE + """S.setRng(() => .3); home(); S.TRAPS.length = 0; const a = mkTrap(1); S.untrapUse(null, a); const t = P.task; P.task = null; P.x += 7; const r0 = rolls('removetrap'), s0 = shards(); S.TASKS.disarm(t);
    out.kept = S.TRAPS.includes(a); out.rolls = rolls('removetrap') - r0; out.shards = shards() - s0""")
  check(r['kept'] and r['rolls'] == 0 and r['shards'] == 0, 'a disarm completion out of reach of the snare does nothing', r)

  # ---- 028 carving ----
  MAKE = """const mk = (type) => { const m = S.spawnMon(type, 1, 0); m.x = P.x + 1; m.y = P.y; S.killMon(m, P); return S.ents.filter(e => e.kind === 'corpse' && e.mon === type).pop(); };
    const blades = () => { for (const id of ['knife', 'dagger']) SF.removeQty(P.pack, id, 99); };
    const loot = () => P.pack.items.filter(i => /hide|meat|bone|sinew|leather/.test(i.id)).reduce((a, i) => a + i.qty, 0);"""
  r = E(pg, MAKE + """S.setRng(() => .3); home(); const wpn = P.equip.weapon; P.equip.weapon = null; blades(); SF.addItem(P.pack, SF.newItem('knife', 1));
    const c = mk('boar'); S.skin(c); out.task = P.task && P.task.kind; const k = P.pack.items.find(i => i.id === 'knife'); S.ACT.drop({ u: k.uid, ok: 1 }); out.blade = !!SF.count(P.pack, 'knife');
    const n0 = loot(); P.task.t1 = S.GT; step(.1); out.gain = loot() - n0; out.skinned = !!c.skinned; window.__c = c; P.equip.weapon = wpn""")
  check(r['task'] == 'skin' and not r['blade'], 'the only blade is dropped while carving', r)
  check(r['gain'] == 0 and not r['skinned'], 'a carve that lands with no blade gives nothing and leaves the body uncarved', r)
  r = E(pg, MAKE + """S.setRng(() => .3); home(); const c = mk('boar'); P.equip.weapon = null; blades(); SF.addItem(P.pack, SF.newItem('knife', 1)); S.skin(c); const n0 = loot(); P.task.t1 = S.GT; step(.1);
    out.gain = loot() - n0; out.skinned = !!c.skinned; const n1 = loot(); S.finishSkin(c); out.again = loot() - n1""")
  check(r['gain'] > 0 and r['skinned'] and r['again'] == 0, 'with a blade a carve still rewards once, and a repeat gives nothing', r)

  # ---- 029 repair ----
  REP = """const stations = () => S.STATIONS.filter(s => ['anvil', 'forge', 'bench'].includes(s.k)); const st = stations()[0];
    const kit = n => { const h = SF.count(P.pack, 'repairkit'); if (h > n) SF.removeQty(P.pack, 'repairkit', h - n); else if (h < n) SF.addItem(P.pack, SF.newItem('repairkit', n - h)); };
    const worn = () => { SF.removeQty(P.pack, 'dagger', 99); const w = SF.newItem('dagger', 1, { cond: 50, maxc: 100 }); SF.addItem(P.pack, w); return P.pack.items.find(i => i.uid === w.uid) || P.pack.items.find(i => i.id === 'dagger'); };
    const startRepair = it => { const k = SF.repairSkill(it.id); const s = S.STATIONS.find(s => (k === 'blacksmithy' ? ['anvil', 'forge'] : ['bench']).includes(s.k)); P.x = s.x + 1.2; P.y = s.y + .5; P.cdA = {}; calm(); P.task = null; S.ACT.repair({ u: it.uid }); return P.task; };"""
  r = E(pg, REP + """S.setRng(() => .3); home(); const it = worn(); kit(1); const t = startRepair(it); out.task = t && t.kind; if (!t) return out;
    out.k = SF.repairSkill(it.id); S.ACT.drop({ u: it.uid, ok: 1 }); out.itemOut = !P.pack.items.some(i => i.uid === it.uid); const r0 = rolls(out.k); t.t1 = S.GT; step(.1);
    out.kit = SF.count(P.pack, 'repairkit'); out.rolls = rolls(out.k) - r0""")
  check(r.get('task') == 'repair' and r.get('itemOut'), 'the item is dropped while it is being repaired', r)
  check(r.get('kit') == 1 and r.get('rolls') == 0, 'a repair of an item that left the pack burns no kit and rolls no skill', r)
  r = E(pg, REP + """S.setRng(() => .3); home(); const it = worn(); kit(1); const t = startRepair(it); out.k = SF.repairSkill(it.id); SF.removeQty(P.pack, 'repairkit', 1); const r0 = rolls(out.k); t.t1 = S.GT; step(.1);
    out.rolls = rolls(out.k) - r0; out.cond = it.cond""")
  check(r['rolls'] == 0 and r['cond'] == 50, 'a repair with the kit gone rolls no skill and repairs nothing', r)
  r = E(pg, REP + """S.setRng(() => .3); home(); const it = worn(); kit(2); const t = startRepair(it); out.k = SF.repairSkill(it.id); P.x += 8; const r0 = rolls(out.k); const t2 = t; P.task = null; S.TASKS.repair(t2);
    out.kit = SF.count(P.pack, 'repairkit'); out.rolls = rolls(out.k) - r0; out.cond = it.cond""")
  check(r['kit'] == 2 and r['rolls'] == 0 and r['cond'] == 50, 'a repair away from the anvil or bench burns no kit and rolls no skill', r)
  r = E(pg, REP + """S.setRng(() => .3); home(); const it = worn(); kit(2); const t = startRepair(it); out.k = SF.repairSkill(it.id); const r0 = rolls(out.k); t.t1 = S.GT; step(.1);
    out.kit = SF.count(P.pack, 'repairkit'); out.rolls = rolls(out.k) - r0; out.cond = it.cond""")
  check(r['kit'] == 1 and r['rolls'] == 1 and r['cond'] == 100, 'a valid repair uses one kit, rolls once and repairs the item', r)
  r = E(pg, REP + """S.setRng(() => .3); home(); const it = worn(); kit(2); P.skills[SF.repairSkill(it.id)].v = 0; const t = startRepair(it); out.k = SF.repairSkill(it.id); const r0 = rolls(out.k);
    const chk = SF.SK.check; SF.SK.check = () => false; t.t1 = S.GT; step(.1); SF.SK.check = chk; out.kit = SF.count(P.pack, 'repairkit'); out.cond = it.cond""")
  check(r['kit'] == 1 and r['cond'] == 50, 'a genuinely failed repair still uses the kit and leaves the item worn', r)

  # ---- Batch 02 stage 2: bard and veterinary targets are re-checked when they land (B02-007, B02-012) ----
  BARD = """const mkm = (type, dx, dy) => { const m = S.spawnMon(type, 1, 0); m.x = P.x + dx; m.y = P.y + dy; m.hp = m.max; m.target = null; m.state = 'idle'; return m; };
    for (const k of ['musicianship', 'provocation']) P.skills[k].v = 1000; if (!SF.count(P.pack, 'lute')) SF.addItem(P.pack, SF.newItem('lute', 1));
    const rng0 = () => { S.setRng(() => 0.001); P.bardReady = 0; };"""
  # provocation: the second tap is the final selection; the bard must still reach both creatures
  r = E(pg, BARD + """home(); rng0(); const a = mkm('rat', 2, 0), b = mkm('boar', 3, 1); S.provokeStart(); S.pickTap([a]); out.asked = !!S.PICKT;
    P.x -= 40; S.pickTap([b]); out.far = { a: !!a.target, b: !!b.target }; out.cd = S.cdLeft('provoke')""")
  check(r['asked'] and not r['far']['a'] and not r['far']['b'] and r['cd'] <= 0, 'provoking when the bard has walked out of range starts no fight and spends no cooldown', r)
  r = E(pg, BARD + """home(); rng0(); const a = mkm('rat', 2, 0), b = mkm('boar', 3, 1); S.provokeStart(); S.pickTap([a]); S.pickTap([b]); out.fight = a.target === b && b.target === a""")
  check(r['fight'], 'a valid provocation still sets the two creatures against each other', r)
  r = E(pg, BARD + """home(); rng0(); const a = mkm('rat', 2, 0), b = mkm('boar', 3, 1); const r0 = SF.SK.BARD.range(P.skills.provocation.v / 10) ; S.provokeStart(); S.pickTap([a]);
    b.x = P.x + r0 + 6; b.y = P.y; a.x = b.x - 1; a.y = b.y; S.pickTap([b]); out.far = { a: !!a.target, b: !!b.target }""")
  check(not r['far']['a'] and not r['far']['b'], 'a second creature outside the bard\'s range cannot be provoked even when it stands next to the first', r)
  # veterinary
  VET = """const pet = () => { const m = S.spawnMon('hound', 1, 0); m.x = P.x + 1; m.y = P.y; m.kind = 'pet'; m.name = 'your hound'; m.max = 60; m.hp = 10; m.target = null; m.loyal = 10; return m; };
    P.skills.veterinary.v = 1000; P.skills.animallore.v = 1000; const bands = n => { const h = SF.count(P.pack, 'bandage'); if (h > n) SF.removeQty(P.pack, 'bandage', h - n); else if (h < n) SF.addItem(P.pack, SF.newItem('bandage', n - h)); };"""
  for why, mut in [('released to the wild', "p.kind = 'mon'"), ('dead', "p.dead = true; p.hp = 0"), ('removed from the world', "p.gone = true")]:
    r = E(pg, VET + f"""S.setRng(() => .01); home(); bands(3); const p = pet(); S.vetStart(p); out.task = P.task && P.task.kind; const t = P.task; {mut}; const r0 = rolls('veterinary'); const hp0 = p.hp; t.t1 = S.GT; step(.1);
      out.rolls = rolls('veterinary') - r0; out.hp = p.hp - hp0; out.bands = SF.count(P.pack, 'bandage')""")
    check(r['task'] == 'vet' and r['rolls'] == 0 and r['hp'] == 0 and r['bands'] == 3, f'a pet {why} while it is treated gets no roll, no healing, and the bandage comes back', r)
  r = E(pg, VET + """S.setRng(() => .01); home(); bands(3); const p = pet(); S.vetStart(p); const t = P.task; t.t1 = S.GT; step(.1); out.healed = p.hp > 10; out.bands = SF.count(P.pack, 'bandage')""")
  check(r['healed'] and r['bands'] == 2, 'a valid treatment still heals the pet and uses one bandage', r)

  check(not errs, 'no page errors', errs[:5])
  b.close()
print(f'{len(fails)} failed' if fails else 'all delayed-action checks passed'); sys.exit(1 if fails else 0)
