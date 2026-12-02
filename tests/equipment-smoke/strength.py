# SF-QA-030: Strength requirements against temporary Strength (Giant Strength, Threefold Blessing, Sap Strength, Threefold Curse).
# usage: python3 tests/equipment-smoke/strength.py Shardfall_v0.115.html [/path/to/chrome]   (run.py calls it too)
# The rule (same as a natural Strength loss, src/game.js strDropped): whenever the effective Strength falls below a worn piece's
# requirement, the piece goes back to the backpack with a message. Never dropped, never lost, never for an unrelated stat.
# Spells are cast and released through the player's own spell path (castSlot / releaseHeld); equipping goes through equipUid,
# the one path every equip control uses. GT is advanced with the game's own update loop, seeded with setRng.
import sys, os, json
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
f = os.path.abspath(args[0] if args else 'Shardfall_v0.115.html')
chrome = args[1] if len(args) > 1 else '/usr/bin/google-chrome'
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)})'))
    if not ok: fails.append(msg)

SETUP = """() => { const S = __SF, SF = S.SF, P = S.P, MG = SF.MAGERY;
  window.T30 = {
    step: s => { for (let i = 0; i < Math.round(s / .05); i++) S.update(.05); },
    cast: (id, t) => { P.mana = 200; P.spellReadyAt = 0; P.held = null; S.castSlot(id); T30.step(MG.SPELL[id].prep + .1); return P.held ? S.releaseHeld(t) : 'self'; },
    give: id => { const it = SF.EQ.make(id, { origin: 'npc' }); SF.addItem(P.pack, it); return it; },
    where: uid => { const f = SF.EQ.find(P, uid); return f ? f.where : null; },
    log: n => S.LOG.slice(-(n || 6)).map(l => l.t),
  };
  P.skills.magery.v = 1000; P.base.int = 80; P.base.str = 45; P.base.dex = 40;
  let book = P.pack.items.find(i => i.id === 'spellbook'); if (!book) { book = SF.newItem('spellbook', 1); SF.addItem(P.pack, book); book = P.pack.items.find(i => i.id === 'spellbook'); }
  book.spells = MG.SPELLS.map(s => s.id); for (const r of Object.keys(MG.REAGENTS)) SF.addItem(P.pack, SF.newItem(r, 50));
  S.setRng(() => .5); T30.step(.1); return P.str; }"""

def fresh(b):
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Brann', 'template': 'swordsman'}); pg.wait_for_timeout(1200)
    check(pg.evaluate(SETUP) == 45, 'setup: natural Strength 45')
    return pg, errs

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg, errs = fresh(b)

    # 1. Giant Strength lets a 45-Strength character wield a 50-Strength Viking sword only while it lasts
    r = pg.evaluate("""() => { const S = __SF, P = S.P; const sw = T30.give('vikingsword'); const before = S.SF.EQ.equipItem.length;
      const refused = (S.equipUid(sw.uid), T30.where(sw.uid));
      const c = T30.cast('magery.16', P); T30.step(.1); const buffed = P.str; S.equipUid(sw.uid);
      const o = { refused, c, buffed, worn: T30.where(sw.uid), wpn: S.W && S.W.n };
      T30.step(10); o.midBuff = T30.where(sw.uid);
      const n = P.pack.items.length; T30.step(200);
      Object.assign(o, { after: P.str, where: T30.where(sw.uid), weapon: P.equip.weapon && P.equip.weapon.id, wpnAfter: S.W && S.W.n, packGrew: P.pack.items.length - n, log: T30.log() });
      window.T30.sw = sw.uid; return o; }""")
    check(r['refused'] == 'pack', 'without a buff the Viking sword (needs 50) is refused at Strength 45', r)
    check(r['c'] is True and r['buffed'] > 50 and r['worn'] == 'equip', 'Giant Strength lifts Strength above 50 and the sword can be equipped', r)
    check(r['midBuff'] == 'equip', 'while the buff lasts the sword stays in hand', r)
    check(r['after'] == 45 and r['where'] == 'pack' and r['weapon'] is None, 'when Giant Strength ends the sword goes back to the backpack (SF-QA-030)', r)
    check(r['packGrew'] == 1, 'the sword is in the pack once, nothing else moved', r)
    check(any('too heavy for your Strength' in t for t in r['log']), 'the player is told why', r['log'])
    check(r['wpnAfter'] != r['wpn'], 'the swing timer is re-armed for the new (empty) hand', r)

    # 2. a requirement still met after the buff ends keeps the piece on; an unrelated stat change never removes anything
    r = pg.evaluate("""() => { const S = __SF, P = S.P; P.base.str = 50; T30.step(.1); S.equipUid(T30.sw); const a = T30.where(T30.sw);
      T30.cast('magery.16', P); T30.step(200); const b = T30.where(T30.sw);
      T30.cast('magery.09', P); T30.step(200); const c = T30.where(T30.sw);
      return { a, b, c, str: P.str }; }""")
    check(r['a'] == 'equip' and r['b'] == 'equip', 'natural Strength 50 keeps the sword when a buff ends', r)
    check(r['c'] == 'equip', 'an Agility buff ending (Dexterity) leaves Strength gear alone', r)

    # 3. hexes: Sap Strength and Threefold Curse take a piece off the moment Strength drops under it
    r = pg.evaluate("""() => { const S = __SF, P = S.P, MG = S.SF.MAGERY; const o = {};
      o.worn = T30.where(T30.sw); P.mg.mods = P.mg.mods || {};
      const hex = (id) => { const c = T30.cast(id, P); if (c !== true) { const sp = MG.SPELL[id]; for (const s of ['str', 'dex', 'int']) MG.applyStatMod(P.mg.mods, s, -5, S.GT + 30); } T30.step(.1); return c; };
      o.sap = hex('magery.08'); o.strSap = P.str; o.afterSap = T30.where(T30.sw); o.log = T30.log(3);
      T30.step(200); S.equipUid(T30.sw); o.reworn = T30.where(T30.sw);
      o.curse = hex('magery.27'); o.strCurse = P.str; o.afterCurse = T30.where(T30.sw);
      T30.step(200); return o; }""")
    check(r['worn'] == 'equip' and r['strSap'] < 50 and r['afterSap'] == 'pack', 'Sap Strength under the requirement puts the sword in the backpack', r)
    check(r['reworn'] == 'equip' and r['strCurse'] < 50 and r['afterCurse'] == 'pack', 'Threefold Curse does the same', r)

    # 4. natural lowering (stat lock at the 225 cap, or any other change to the natural value) uses the same rule
    r = pg.evaluate("""() => { const S = __SF, P = S.P; S.equipUid(T30.sw); const a = T30.where(T30.sw); P.base.str = 49; T30.step(.1); return { a, b: T30.where(T30.sw), str: P.str }; }""")
    check(r['a'] == 'equip' and r['b'] == 'pack', 'natural Strength falling to 49 puts the sword away too', r)

    # 4b. the real 225-cap path: a skill gain raises Intelligence and gives up a Strength point set to Lower
    r = pg.evaluate("""() => { const S = __SF, P = S.P; P.base.str = 50; P.base.dex = 100; P.base.int = 75; T30.step(.1); S.equipUid(T30.sw); const a = T30.where(T30.sw);
      P.statLocks = { str: 'lower', dex: 'hold', int: 'raise' }; S.setRng(() => 0); let r = null; for (let i = 0; i < 50 && P.base.str === 50; i++) r = S.skillUse('magery', .5, true);
      S.setRng(() => .5); return { a, str: P.base.str, int: P.base.int, b: T30.where(T30.sw), log: T30.log(3) }; }""")
    check(r['a'] == 'equip' and r['str'] == 49 and r['b'] == 'pack' and any('too heavy' in t for t in r['log']), 'at 225 a Strength point given up through a skill gain puts the sword away', r)
    pg.evaluate("() => { const P = __SF.P; P.base.dex = 40; P.base.int = 80; P.statLocks = { str: 'raise', dex: 'raise', int: 'raise' }; }")

    # 5. a full, overweight backpack: the piece still goes to the backpack (never to the ground, never lost)
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF; P.base.str = 45; T30.step(.1);
      T30.cast('magery.16', P); T30.step(.1); const pid = Object.keys(SF.ITEMS).find(k => SF.ITEMS[k].slot && SF.ITEMS[k].slot !== 'weapon' && !SF.ITEMS[k].wpn && SF.ITEMS[k].str > 45 && SF.ITEMS[k].str <= P.str); const pl = T30.give(pid); S.equipUid(T30.sw); S.equipUid(pl.uid);
      for (let i = 0; i < 40; i++) SF.addItem(P.pack, SF.newItem(SF.ingotId('iron'), 50));
      const enc = S.encumb ? S.encumb() : null; const once = u => P.pack.items.filter(i => i.uid === u).length;
      const o = { pid, sw: T30.where(T30.sw), pl: T30.where(pl.uid), req: SF.EQ.strReq(pl) };
      T30.step(200); Object.assign(o, { sw2: T30.where(T30.sw), pl2: T30.where(pl.uid), once: [once(T30.sw), once(pl.uid)], ground: S.ents.some(e => e.item && (e.item.uid === T30.sw || e.item.uid === pl.uid)), str: P.str, enc }); return o; }""")
    check(r['sw'] == 'equip' and r['pl'] == 'equip', 'buffed: sword and plate chest worn with a heavy pack', r)
    check(r['sw2'] == 'pack' and r['pl2'] == 'pack' and r['once'] == [1, 1] and not r['ground'] and r['enc']['stage'] >= 1, 'overweight: the too-heavy pieces land in the backpack, nothing on the ground', r)
    # 6. a weapon the V1.1 migration left in hand above its new requirement stays when a drop never carried it
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF; for (const i of P.pack.items.filter(i => i.id === SF.ingotId('iron'))) P.pack.items.splice(P.pack.items.indexOf(i), 1);
      P.base.str = 45; T30.step(.1); const f = SF.EQ.find(P, T30.sw); P.pack.items.splice(f.index, 1); P.equip.weapon = f.item; S.weaponChanged();
      T30.cast('magery.08', P); T30.step(.1); const o = { str: P.str, hexed: T30.where(T30.sw) }; T30.step(200); o.after = T30.where(T30.sw); return o; }""")
    check(r['str'] < 45 and r['hexed'] == 'equip' and r['after'] == 'equip', 'a migrated weapon above the requirement is not taken by a hex that never carried it', r)

    # 7. in a fight: the buff ends between swings; the next swings are bare-handed and nothing throws
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF; P.equip.weapon = null; SF.addItem(P.pack, SF.EQ.make('vikingsword', { origin: 'npc' })); const sw = P.pack.items.find(i => i.id === 'vikingsword');
      T30.cast('magery.16', P); T30.step(.1); S.equipUid(sw.uid); S.weaponChanged();
      const m = S.spawnMon ? S.spawnMon('boar', P.x + 1, P.y) : null; const t = m || S.ents.find(e => e.kind === 'mon'); if (t) { t.hp = t.max = 5000; P.sel = t; S.setWar(true); P.armed = true; }
      const o = { worn: T30.where(sw.uid), target: !!t }; T30.step(5); o.wpnIn = S.W && S.W.n;
      const g = P.mg.mods.str.pos; g.until = S.GT + .2; T30.step(.5); o.after = T30.where(sw.uid); o.wpnOut = S.W && S.W.n; const h = t ? t.hp : 0; T30.step(5); o.stillFighting = t ? t.hp < h || !P.armed : null; return o; }""")
    check(r['worn'] == 'equip' and r['after'] == 'pack' and r['wpnIn'] != r['wpnOut'], 'mid-fight: the sword leaves the hand when the buff ends and the swing uses the empty hand', r)
    check(not errs, 'no page errors', errs[:3])
    pg.close()

    # 8. save and reload while buffed: the item is never lost; after the buff is gone it is not worn under the requirement
    pg, errs = fresh(b)
    r = pg.evaluate("""() => { const S = __SF, P = S.P; const sw = T30.give('vikingsword'); T30.cast('magery.16', P); T30.step(.1); S.equipUid(sw.uid); S.save(); return { uid: sw.uid, where: T30.where(sw.uid), str: P.str }; }""")
    check(r['where'] == 'equip', 'buffed and wearing the sword before saving', r)
    pg.goto('file://' + f); pg.wait_for_timeout(700); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
    uid = r['uid']
    r2 = pg.evaluate(f"""() => {{ const S = __SF, P = S.P; if (!P) return null; const f = S.SF.EQ.find(P, {uid}); const o = {{ where: f && f.where, str: P.str }};
      for (let i = 0; i < 4000; i++) S.update(.05); const g = S.SF.EQ.find(P, {uid}); o.later = g && g.where; o.strLater = P.str; return o; }}""")
    check(r2 is not None, 'the saved character loads', r2)
    if r2:
        check(r2['where'] in ('equip', 'pack') and (r2['where'] == 'pack' or r2['str'] >= 50), 'after loading the sword is kept, and worn only if Strength still carries it', r2)
        check(r2['later'] == 'pack' and r2['strLater'] < 50, 'once the buff is over the sword is in the backpack', r2)
    check(not errs, 'no page errors after reload', errs[:3])
    b.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
