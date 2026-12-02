# Chest lifecycle (QA SF-QA-011 + SF-QA-013) in the real game (Playwright + Chrome):
#   python3 tests/chest-smoke/run.py Shardfall_v0.107.html [/path/to/chrome]
# The lid of a locked chest opens once, by one physical opening shared by every route (a picked lock, Open Seal then Interact):
# an armed ordinary trap fires exactly once before the loot shows, a rune trap and an ordinary trap both fire, a disarmed chest
# fires nothing, a lethal trap never shows the loot window to the ghost, and reopening an open chest only reopens its window.
# A lockpicking completion is checked again when it lands: no pick left, a chest already opened or unsealed (Open Seal while the
# pick was in progress), a chest out of reach or gone, or a second completion all do nothing (no skill roll, no trap, no new
# loot). Generated loot is never rolled again or replaced, and opened contents come back unchanged through a save and reload.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); URL = 'file://' + f
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:700]))
  if not c: fails.append(msg)

# shared helpers, defined once per page as window.__CT
HELP = r"""() => { const S = __SF, P = S.P, SF = S.SF, MG = SF.MAGERY;
  const step = sec => { for (let i = 0, n = Math.round(sec / .05); i < n; i++) S.update(.05); };
  const key = c => c.y * S.GW + c.x;
  // a tier-1 chest with a free tile beside it; every creature removed so nothing interrupts
  let chest = null, spot = null;
  for (const c of S.CHESTS.values()) { if (c.treasure) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) { const x = c.x + .5 + dx, y = c.y + .5 + dy; if (S.canStand(P, x, y)) { chest = c; spot = [x, y]; break; } } if (chest) break; }
  const calm = () => { for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'npc') { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); } };
  const home = () => { P.x = spot[0]; P.y = spot[1]; P.task = null; calm(); };
  const reset = (c, trap) => { c.open = false; c.cont = null; c.refill = 0; c.trap = trap; c.trapSeen = false; c.rtrap = null; c.unsealed = 0; c.mlock = 0; c.picked = null; };
  const picks = n => { const have = SF.count(P.pack, 'lockpick'); if (have > n) SF.removeQty(P.pack, 'lockpick', have - n); else if (have < n) SF.addItem(P.pack, SF.newItem('lockpick', n - have)); };
  const fired = () => S.LOG.filter(l => /chest explodes|poison needle/.test(l.t)).length;
  const runes = () => S.LOG.filter(l => /rune trap bursts in your face/.test(l.t)).length;
  let rolls = 0; const chk = SF.SK.check; SF.SK.check = function (p, k) { if (k === 'lockpicking') rolls++; return chk.apply(this, arguments); };
  const uids = c => c && c.cont ? c.cont.items.map(i => i.uid).sort((a, b) => a - b) : null;
  const cast = (id, t) => { P.mana = 200; P.spellReadyAt = 0; P.held = null; P.prep = null; S.castSlot(id); step(MG.SPELL[id].prep + .1); return P.held ? S.releaseHeld(t) : 'self-released'; };
  const heal = () => { P.hp = SF.maxHp(P); P.poison = null; };
  P.skills.lockpicking.v = 1000; P.skills.magery.v = 1000; P.base.int = 100; P.int = 100;
  const book = P.pack.items.find(i => i.id === 'spellbook'); if (book) book.spells = MG.SPELLS.map(s => s.id);
  for (const r of Object.keys(MG.REAGENTS)) SF.addItem(P.pack, SF.newItem(r, 40));
  window.__CT = { S, P, SF, step, key, chest, spot, home, reset, picks, fired, runes, rolls: () => rolls, uids, cast, heal };
  return { found: !!chest, tier: chest && chest.tier, key: chest && key(chest) }; }"""
E = lambda pg, body: pg.evaluate('() => { const { S, P, SF, step, key, chest: c, home, reset, picks, fired, runes, rolls, uids, cast, heal } = window.__CT, out = {}; ' + body + '; return out; }')

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto(URL); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'mage'}); pg.wait_for_timeout(1200)
  r = pg.evaluate(HELP); check(r['found'], 'a dungeon chest with a free tile beside it', r)

  # 1. SF-QA-011: Open Seal, then Interact: the armed ordinary trap fires once before the loot shows
  r = E(pg, """S.setRng(() => .3); home(); reset(c, 40); heal(); const f0 = fired();
    out.cast = cast('magery.23', { x: c.x + .5, y: c.y + .5 }); out.afterSpell = { open: c.open, trap: c.trap, cont: !!c.cont };
    S.interactExtra(); out.fired = fired() - f0; out.trap = c.trap; out.open = c.open; out.panel = S.PANEL; out.loot = !!(P.lootOpen && P.lootOpen.cont === c.cont && c.cont);
    out.items = uids(c); S.closePanel && S.closePanel(); P.lootOpen = null; heal();
    S.interactExtra(); out.fired2 = fired() - f0; out.same = JSON.stringify(uids(c)) === JSON.stringify(out.items) && P.lootOpen && P.lootOpen.cont === c.cont""")
  check(r['afterSpell']['trap'] == 40 and not r['afterSpell']['cont'], 'Open Seal undoes the lock but leaves the trap armed and rolls no loot yet', r)
  check(r['fired'] == 1 and r['trap'] == 0 and r['open'] and r['loot'] and r['panel'] == 'loot', 'Open Seal then Interact: the ordinary trap fires once, then the loot shows', r)
  check(r['fired2'] == 1 and r['same'], 'reopening the open chest fires nothing and shows the same loot', r)

  # 2. a picked lock on a trapped chest: fires once; on a disarmed chest: fires nothing
  r = E(pg, """S.setRng(() => .3); home(); reset(c, 40); heal(); picks(2); const f0 = fired(), r0 = rolls();
    S.interactExtra(); out.task = P.task && P.task.kind; P.task.t1 = S.GT; step(.1); out.fired = fired() - f0; out.rolls = rolls() - r0; out.open = c.open; out.loot = !!(P.lootOpen && P.lootOpen.cont === c.cont);
    P.lootOpen = null; heal(); reset(c, 0); const f1 = fired(); S.interactExtra(); P.task.t1 = S.GT; step(.1); out.fired0 = fired() - f1; out.open0 = c.open""")
  check(r['task'] == 'lock' and r['rolls'] == 1 and r['fired'] == 1 and r['open'] and r['loot'], 'a picked trapped chest: one skill roll, the trap fires once, the loot shows', r)
  check(r['fired0'] == 0 and r['open0'], 'a picked chest with no trap (disarmed) fires nothing', r)

  # 3. SF-QA-013: the last pick leaves the pack while the lock is being picked (the real Drop action)
  r = E(pg, """S.setRng(() => .3); P.lootOpen = null; home(); reset(c, 40); heal(); picks(1); const f0 = fired(), r0 = rolls(), lv = P.skills.lockpicking.v;
    S.interactExtra(); out.task = P.task && P.task.kind; const pk = P.pack.items.find(i => i.id === 'lockpick'); S.ACT.drop({ u: pk.uid }); out.picks = SF.count(P.pack, 'lockpick');
    P.task.t1 = S.GT; step(.1); out.open = c.open; out.cont = !!c.cont; out.rolls = rolls() - r0; out.fired = fired() - f0; out.trap = c.trap; out.loot = !!P.lootOpen""")
  check(r['task'] == 'lock' and r['picks'] == 0, 'the pick is dropped while the lock is being picked', r)
  check(not r['open'] and not r['cont'] and r['rolls'] == 0 and r['fired'] == 0 and r['trap'] == 40 and not r['loot'], 'a completion with no pick left does nothing: no skill roll, no trap, no loot', r)

  # 4. SF-QA-013: Open Seal and Interact while the pick is still in progress; the stale completion must not reroll
  r = E(pg, """S.setRng(() => .3); P.lootOpen = null; home(); reset(c, 40); heal(); picks(2); const f0 = fired();
    S.interactExtra(); const t = P.task; out.task = t && t.kind; t.t1 = S.GT + 60;
    cast('magery.23', { x: c.x + .5, y: c.y + .5 }); out.taskKept = P.task === t; S.interactExtra(); out.fired = fired() - f0; const cont = c.cont; out.items = uids(c);
    P.lootOpen = null; heal(); const r0 = rolls(); if (P.task) { P.task.t1 = S.GT; step(.1); } else S.TASKS.lock(t);
    out.rolls = rolls() - r0; out.same = c.cont === cont && JSON.stringify(uids(c)) === JSON.stringify(out.items); out.fired2 = fired() - f0;
    const r1 = rolls(); S.TASKS.lock(t); S.TASKS.lock(t); out.dupRolls = rolls() - r1; out.dupSame = c.cont === cont && JSON.stringify(uids(c)) === JSON.stringify(out.items); out.fired3 = fired() - f0""")
  check(r['task'] == 'lock' and r['taskKept'] and r['fired'] == 1 and r['items'], 'Open Seal and Interact while picking: the lid opens once and the trap fires once', r)
  check(r['rolls'] == 0 and r['same'] and r['fired2'] == 1, 'the pending pick that lands on the open chest does nothing (no skill roll, same loot)', r)
  check(r['dupRolls'] == 0 and r['dupSame'] and r['fired3'] == 1, 'duplicate completions never reroll or replace the loot', r)

  # 5. a pick completion after the player was moved away (a gate, a teleport) or after the chest went away does nothing
  r = E(pg, """S.setRng(() => .3); P.lootOpen = null; home(); reset(c, 0); heal(); picks(2); S.interactExtra(); const t = P.task; P.task = null; P.x += 6; const r0 = rolls();
    S.TASKS.lock(t); out.far = { open: c.open, rolls: rolls() - r0 }; home();
    const ghost = Object.assign({}, c); S.TASKS.lock(Object.assign({}, t, { chest: ghost })); out.gone = { open: ghost.open || c.open, rolls: rolls() - r0 }""")
  check(not r['far']['open'] and r['far']['rolls'] == 0, 'a completion out of reach does nothing', r)
  check(not r['gone']['open'] and r['gone']['rolls'] == 0, 'a completion on a chest that is no longer in the world does nothing', r)

  # 6. a rune trap and an ordinary trap on the same latch both fire, once each
  r = E(pg, """S.setRng(() => .3); P.lootOpen = null; home(); reset(c, 40); heal(); P.hp = 999; P.base.str = 100; const f0 = fired(), q0 = runes();
    c.rtrap = { M: 20, E: 20, by: 'Mara' }; cast('magery.23', { x: c.x + .5, y: c.y + .5 }); S.interactExtra(); out.fired = fired() - f0; out.runes = runes() - q0; out.open = c.open; out.rtrap = !!c.rtrap;
    P.lootOpen = null; S.interactExtra(); out.fired2 = fired() - f0; out.runes2 = runes() - q0""")
  check(r['fired'] == 1 and r['runes'] == 1 and r['open'] and not r['rtrap'], 'rune trap and ordinary trap both fire once when the lid opens', r)
  check(r['fired2'] == 1 and r['runes2'] == 1, 'reopening fires neither again', r)

  # 7. a lethal trap: the opener dies, no loot window for the ghost, the contents stay in the chest
  r = E(pg, """S.setRng(() => .3); P.lootOpen = null; home(); reset(c, 70); heal(); picks(2); S.interactExtra(); P.hp = 1; P.task.t1 = S.GT; step(.1);
    out.ghost = !!P.ghost; out.loot = !!P.lootOpen; out.panel = S.PANEL; out.open = c.open; out.items = (uids(c) || []).length""")
  check(r['ghost'] and not r['loot'] and r['panel'] != 'loot', 'a lethal chest trap (picked lock): the ghost never sees the loot window', r)
  check(r['open'] and r['items'] > 0, 'the contents stay in the opened chest for later', r)
  r = E(pg, """S.resurrect && S.resurrect(); P.ghost = false; heal(); P.lootOpen = null; home(); reset(c, 70);
    if (!P.pack.items.some(i => i.id === 'spellbook')) { const bk = SF.newItem('spellbook', 1); bk.spells = SF.MAGERY.SPELLS.map(s => s.id); SF.addItem(P.pack, bk); for (const k of Object.keys(SF.MAGERY.REAGENTS)) SF.addItem(P.pack, SF.newItem(k, 20)); }   // the first death left the book on the body
    S.setRng(() => .3); cast('magery.23', { x: c.x + .5, y: c.y + .5 }); P.hp = 1; S.interactExtra();
    out.ghost = !!P.ghost; out.loot = !!P.lootOpen; out.panel = S.PANEL""")
  check(r['ghost'] and not r['loot'] and r['panel'] != 'loot', 'a lethal chest trap (Open Seal then Interact): the ghost never sees the loot window', r)
  r = E(pg, """S.resurrect && S.resurrect(); P.ghost = false; heal(); P.lootOpen = null; home(); const was = uids(c), f0 = fired(); S.interactExtra(); out.ghostTry = P.ghost; out.same = JSON.stringify(uids(c)) === JSON.stringify(was); out.fired = fired() - f0; out.loot = !!P.lootOpen""")
  check(r['same'] and r['fired'] == 0 and r['loot'], 'after resurrection the same contents wait in the chest, no trap fires again', r)

  # 8. a tinker's lockbox: no pick left at completion, or already unlocked, does nothing
  r = E(pg, """S.setRng(() => .3); P.lootOpen = null; home(); heal(); picks(1); const bx = SF.newItem('lockbox', 1, { cond: 100 }); bx.locked = true; bx.lockLvl = 20; SF.addItem(P.pack, bx); const box = P.pack.items.find(i => i.id === 'lockbox' && i.locked);
    P.ghost = false; S.lockUse(box); out.task = P.task && P.task.kind; const t = P.task; if (!t) return out; const pk = P.pack.items.find(i => i.id === 'lockpick'); S.ACT.drop({ u: pk.uid }); const r0 = rolls(); t.t1 = S.GT; step(.1);
    out.noPick = { locked: box.locked, rolls: rolls() - r0 }; picks(1); P.task = null; S.lockUse(box); if (P.task) P.task.t1 = S.GT; step(.1); out.ok = { locked: box.locked, rolls: rolls() - r0 };
    S.TASKS.lock(t); out.again = { rolls: rolls() - r0 }""")
  check(r.get('task') == 'lock' and r.get('noPick', {}).get('locked') and r['noPick']['locked'] and r['noPick']['rolls'] == 0, 'lockbox: a completion with no pick left does nothing', r)
  check(r.get('ok') and not r['ok']['locked'] and r['ok']['rolls'] == 1 and r['again']['rolls'] == 1, 'lockbox: a valid pick opens it; a stale completion on the open box rolls nothing', r)

  # 9. save and reload keep a legitimately opened chest's contents; nothing is rerolled and no trap fires
  r = E(pg, """S.setRng(() => .3); P.ghost = false; heal(); P.lootOpen = null; home(); reset(c, 40); picks(2); S.interactExtra(); P.task.t1 = S.GT; step(.1); out.open = c.open; out.items = uids(c); out.key = key(c); window.__spot = [P.x, P.y]; S.save()""")
  check(r['open'] and r['items'], 'a chest opened and saved', r)
  saved = r
  pg.goto(URL); pg.wait_for_selector('[data-c=cont]', timeout=10000); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P'); pg.wait_for_timeout(500)
  r = pg.evaluate("""(k) => { const S = __SF, P = S.P, c = S.CHESTS.get(k); if (!c) return { missing: true }; P.x = c.x + .5 + 1; P.y = c.y + .5; if (!S.canStand(P, P.x, P.y)) { P.x = c.x + .5; P.y = c.y + 1.5; }
    for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'npc') { e.gone = true; S.ents.splice(S.ents.indexOf(e), 1); }
    const f0 = S.LOG.filter(l => /chest explodes|poison needle/.test(l.t)).length; S.interactExtra();
    return { open: c.open, trap: c.trap, items: c.cont ? c.cont.items.map(i => i.uid).sort((a, b) => a - b) : null, loot: !!(P.lootOpen && P.lootOpen.cont === c.cont), fired: S.LOG.filter(l => /chest explodes|poison needle/.test(l.t)).length - f0 }; }""", saved['key'])
  check(r.get('open') and r.get('items') == saved['items'] and r.get('loot') and r.get('fired') == 0 and r.get('trap') == 0, 'after reload the opened chest has the same items, reopens without a trap or a reroll', [r, saved['items']])

  check(not errs, 'no page errors', errs[:5])
  b.close()
print(f'{len(fails)} failed' if fails else 'all chest checks passed'); sys.exit(1 if fails else 0)
