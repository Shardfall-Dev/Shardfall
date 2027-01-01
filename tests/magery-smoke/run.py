# Browser smoke run for the Magery integration (needs Python Playwright + Chrome).
# usage: python3 tests/magery-smoke/run.py Shardfall_v0.16.html [/path/to/chrome]
import sys, json, os, subprocess
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.16.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
EXPECT = {
  # mind, meteor and the fire pulses land on creatures, where an attack spell does double (MG.VS_CREATURE, PL-08-01)
  'casting.js': {'held': 'magery.05', 'release': True, 'learn': True, 'held2': 'magery.18', 'heldAt3': True, 'burst': {'hits': [2, 3.1]}},
  'spells.js': {'mind': 28, 'quake': {'b2': 46, 'self': True}, 'meteor': [22, 22, 22], 'reactiveAfter': {'pool': 15, 'houndLost': 2, 'playerLost': 0}, 'firePulsesWithinSecond': 4,
                'dispel': {'midBlocked': True, 'passAfterDispel': True}, 'immune': True, 'rebindWhileImmune': False, 'banished': True, 'creatureExpired': True, 'recall': True,
                'overweightRejected': True, 'gatePanel': 'mgate', 'invis': True, 'invisAfterMove': False, 'night': True, 'form': 'boar', 'armed': True, 'remoteSpent': True, 'opened': True, 'savedHot': {'k': 'spell', 'id': 'magery.42'}},
  'cancel.js': {'hiddenIdle': True, 'prepGone': True, 'reserved': 4, 'prepLedger': {'pearlsBack': True, 'refundOnCancel': 2}, 'held': True, 'heldGone': True, 'recovering': True, 'holdLedger': {'pearls': True, 'refundOnCancel': 0}, 'escCleared': True},
  'precast.js': {'swingsDuringPrep': 0, 'held': 'magery.05', 'holdFor': 30, 'swingsWhileHeld': True, 'steadyTimer': True, 'stillHeldAt10': True, 'armedStill': True, 'heldAfterBlow': True,
                 'comboRelease': True, 'releaseDelay': 0, 'spellLanded': True, 'nextSwingOnSchedule': True, 'held2': True, 'esc': {'r': 'spell', 'heldGone': True, 'armed': True, 'sel': True},
                 'heldAt29': True, 'fadedAt30': True},
  # SF-QA-009: Gate and Recall land you and your pets on legal ground beside the mark (real map: a wall, the shore, a prop; a creature on the spot;
  # synthetic: the map's last tile, a one-tile walled pocket); a refused step does not throw the gate prompt up again until you step out
  'landing.js': {'home': True, 'wall': {'panel': 'mgate', 'moved': True, 'legal': True, 'near': True, 'sameLevel': True, 'sight': True}, 'coast': {'panel': 'mgate', 'moved': True, 'legal': True, 'near': True, 'sameLevel': True, 'sight': True}, 'prop': {'panel': 'mgate', 'moved': True, 'legal': True, 'near': True, 'sameLevel': True, 'sight': True}, 'occupied': dict({'panel': 'mgate', 'moved': True, 'legal': True, 'near': True, 'sameLevel': True, 'sight': True}, clearOfCreature=True), 'edge': dict({'panel': 'mgate', 'moved': True, 'legal': True, 'near': True, 'sameLevel': True, 'sight': True}, onMap=True),
                 'pocket': dict({'panel': 'mgate', 'moved': True, 'legal': True, 'near': True, 'sameLevel': True, 'sight': True}, onMouth=True), 'pets_wall': {'legal': True, 'came': True, 'sight': True, 'sameLevel': True, 'apart': True}, 'pets_coast': {'legal': True, 'came': True, 'sight': True, 'sameLevel': True, 'apart': True}, 'recallPets': dict({'legal': True, 'came': True, 'sight': True, 'sameLevel': True, 'apart': True}, onMark=True),
                 'refused': {'panel': 'mgate', 'stayed': True, 'reopened': False, 'promptAfterStepOut': True, 'crossed': True}},
  'invis.js': {'cast': True, 'beforeExpiry': True, 'afterExpiry': False, 'flagCleared': True, 'hunted': True, 'skillHideKept': True, 'skillFlagGone': True, 'manualCleared': True, 'rehideKept': True, 'recast': True, 'recastEnds': True, 'moved': False},
  # UOR-1a / UOR-1b: bank notes at the bank panel; the rune tome window, recall to a tome entry and a charge with no Magery
  'tome.js': {'bankPanel': 'bank', 'input': True, 'wrote': True, 'note': {'value': 2500, 'name': 'Bank note · 2,500 gold'}, 'bankAfter': 1500, 'cash': True, 'bankCashed': 4000, 'noteGone': True,
              'tomePanel': 'mtome', 'added': True, 'runes': 1, 'runesLeft': 0, 'charged': True, 'charges': 3, 'held': True, 'runePanel': 'mrunes', 'chosen': True, 'recalled': True,
              'go': True, 'chargeRecall': True, 'chargesAfter': 2, 'out': True, 'runeBack': True},
  # UOR-1c / UOR-9b: the tailor's dye tub and dyes, the tub window dyes and washes a worn shirt; a book is written, titled, signed and then locked
  'dyebooks.js': {'tailorStock': True, 'mageBook': True, 'tubPanel': 'dyetub', 'pour': True, 'uses': 4, 'potsLeft': 1, 'tubName': 'Dye tub (woad blue, 4 uses)', 'dye': True, 'shirtDye': '#3f5f94', 'usesAfter': 3,
                  'wash': True, 'shirtWashed': True, 'bootsListed': False, 'bookPanel': 'book', 'area': True, 'titleBox': True, 'titled': True, 'title': 'Tide Notes', 'saved': True,
                  'page0': 'The tide came in at dusk.\n\nGulls everywhere.', 'next': True, 'pages': 2, 'signed': True, 'by': 'Tess', 'name': '"Dawn Notes" by Tess', 'typedKept': True, 'readOnly': True, 'cannotEdit': True},
  # SBX-6: disguise kits offline (another name and face, witnesses know only the face they saw, wears off, slips on a guard's blow and an attack, a criminal is refused)
  'disguise.js': {'tailorStock': True, 'worn': True, 'kitName': True, 'overhead': True, 'ownKept': True, 'newFace': True, 'uses': 4, 'kitLabel': 'Disguise kit (4 uses)',
                  'knownInDisguise': True, 'off': True, 'unknownBarefaced': True, 'unknownNewFace': True, 'woreOff': True, 'guardTore': True, 'wornAgain': True, 'slipped': True,
                  'criminal': True, 'criminalRefused': True, 'usesLeft': 1, 'newName': True},
  # GA2-01: offline Stealing weighs the actual crafted piece (material mass), as the server does
  'theft.js': {'golden_ringmail_tunic': {'stones': 13, 'heavy': True, 'stolen': False, 'once': True}, 'mithril_plate_chest': {'stones': 6.3, 'heavy': False, 'stolen': True, 'once': True},
               'iron_ringmail_tunic': {'stones': 10, 'heavy': False, 'stolen': True, 'once': True}, 'iron_plate_chest': {'stones': 14, 'heavy': True, 'stolen': False, 'once': True}},
  # UOR-9b / UOR-1d: the bank's notice board (pin, take down) and an escorted traveller who follows and pays at the destination
  'contracts.js': {'three': True, 'listed': True, 'noPostForm': True, 'notBefore': True, 'take': True, 'taken': True, 'ownWeapon': True, 'spell': True, 'pet': True, 'wound': True, 'counted': True, 'claim': True, 'huntPaid': True, 'huntGone': True, 'refused': True, 'deliver': True, 'dlvPaid': True, 'kept': True, 'lapsed': True, 'freed': True},
  'boards.js': {'town': True, 'bankHasBoard': True, 'open': True, 'panel': 'board', 'pin': True, 'listed': True, 'mine': True, 'removed': True, 'take': True, 'traveller': True, 'followed': True, 'close': True, 'claim': True, 'over': True, 'feePositive': True, 'isles': True, 'again': True, 'spot': True, 'ferried': True, 'stair': True, 'saved': True, 'resumed': True, 'hurt': True, 'slain': True, 'noRest': True, 'cleared': True},
  # SBX-3: crafting work orders at an armourer (the hour's offer, once an hour, hand in crafted pieces, paid from the purse with a reward)
  'workorders.js': {'most': True, 'keeper': True, 'tab': True, 'offerShown': True, 'take': True, 'order': True, 'saved': True, 'onceAnHour': True, 'fill': True, 'paid': True, 'orderGone': True, 'boughtKept': True, 'reward': True, 'purse': True},
  # QA III (#506): binds break on a wound with the immunity after, walls honour the immunity, Blink Step lands while rooted or overweight
  'control.js': {'mobDamageBreaks': {'bound': True, 'rootedAfterHit': False, 'immuneAfter': True}, 'mobSecondBind': {'extended': False},
                 'selfDamageBreaks': {'bound': True, 'dur': 2, 'rootedAfterHit': False, 'immuneAfter': True}, 'fieldWhileImmune': {'immune': True, 'rooted': False},
                 'blinkRooted': {'rooted': True, 'released': True, 'moved': 3}, 'heldBlinkRooted': {'held': True, 'rooted': True, 'moved': 3},
                 'blinkOverweight': {'released': True, 'moved': -3}},
  # a new mage at Magery 50.0 knows circle I alone, which teaches to 20.0: said once, with a circle that would teach; the spellbook lists them
  'outgrown.js': {'first': True, 'quietWhileItTeaches': True, 'notAtOnce': True, 'said': 1, 'names': True, 'once': True, 'book': True},
  'targeting.js': {'keptAfterMiss': True, 'harmKeptAtFeet': True, 'releasedOnTap': True, 'friendAtFeet': True, 'scrollInterrupt': {'after': {'scroll': 1, 'manaLost': 3}}, 'scrollHeld': 'magery.12', 'scrollLeft': 0},
}
def sub(exp, got, path=''):
  bad = []
  if isinstance(exp, dict):
    for k, v in exp.items(): bad += sub(v, (got or {}).get(k), path + '.' + k)
  elif exp != got: bad.append(f'{path}: expected {exp!r}, got {got!r}')
  return bad
fails = 0
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  for name, exp in EXPECT.items():
    errs = []; pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'mage'}); pg.wait_for_timeout(1200)
    # fixture: these scenarios were written for the pre-v0.30 "Group healer" (40 / 40 / 70, every reagent and a rune); the v0.30
    # Mage starts at 15 / 10 / 40 with only the starter spells' reagents (see tests/creation-smoke for the real kit)
    pg.evaluate("() => { const P = __SF.P; Object.assign(P.base, { str: 40, dex: 40, int: 70 }); P.str = 40; P.dex = 40; P.int = 70; P.mana = 70; P.stam = 40; P.hp = __SF.SF.maxHp(P); }")
    pg.evaluate("() => { const SF = __SF.SF; for (const r of Object.keys(SF.MAGERY.REAGENTS)) SF.addItem(__SF.P.pack, SF.newItem(r, 12)); SF.addItem(__SF.P.pack, SF.newItem('rune', 1)); }")
    out = pg.evaluate(open(os.path.join(here, name)).read()); bad = sub(exp, out) + [f'page error: {e}' for e in errs]
    print(('ok   ' if not bad else 'FAIL ') + name); [print('     ' + x) for x in bad]; fails += len(bad); pg.close()
  # what answers a summoning looks like itself: the elementals and the daemon come from the creature sheets, never the plain shape
  pg = b.new_page(viewport={'width': 900, 'height': 600}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'mage'}); pg.wait_for_timeout(1200)
  pg.evaluate("() => { const S = __SF, P = S.P; window.__sum = ['magery.60', 'magery.61', 'magery.62', 'magery.63', 'magery.64'].map((id, i) => S.addEnt({ kind: 'pet', type: null, name: id, x: P.x + 1 + i * .4, y: P.y, hp: 9, max: 9, until: 1e9, order: 'stay', slots: 0, summon: { id } })); }")
  try: pg.wait_for_function("() => __sum.every(e => e._art)", timeout=15000); plain = []
  except Exception: plain = pg.evaluate("() => __sum.filter(e => !e._art).map(e => e.name)") or ['?']
  bad = [f'drawn as a plain shape: {x}' for x in plain] + [f'page error: {e}' for e in errs]
  print(('ok   ' if not bad else 'FAIL ') + 'summoned elementals and daemon are drawn from the creature sheets'); [print('     ' + x) for x in bad]; fails += len(bad); pg.close()
  # phone (v0.60): while a spell is held the held-spell button sits on screen with its time left, and tapping it lets the spell go
  ctx = b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'mage'}); pg.wait_for_timeout(1200)
  st = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF; for (const r of Object.keys(SF.MAGERY.REAGENTS)) SF.addItem(P.pack, SF.newItem(r, 4)); P.skills.magery.v = 1000; P.base.int = P.int = 100; P.mana = 100; P.spellReadyAt = 0;
    S.setRng(() => .01);   // the prepare roll is chance (R() < chance): an unpinned roll could fizzle the cast, leave no held spell and hide the button (flaky CI, smoke 4)
    S.castSlot('magery.05'); for (let i = 0; i < 30; i++) S.update(.05); S.refreshHud(); const b = document.querySelector('#b-mcancel'), r = b.getBoundingClientRect();
    return { held: !!P.held, shown: !b.hidden, onScreen: r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, label: b.querySelector('small').textContent }; }""")
  # tap only a button that is shown (a hidden one made Playwright wait out its timeout and hide the real failure); otherwise the checks above report why
  if st['shown']: pg.tap('#b-mcancel', timeout=5000)
  pg.wait_for_timeout(100); gone = pg.evaluate("!__SF.P.held"); pg.evaluate("__SF.setRng(null)")
  bad = [f'{k}: {v!r}' for k, v in st.items() if k != 'label' and v is not True] + ([] if st['label'].startswith('held 2') else [f"label: {st['label']!r}"]) + ([] if gone else ['tap did not let the spell go']) + [f'page error: {e}' for e in errs]
  print(('ok   ' if not bad else 'FAIL ') + 'phone held-spell button'); [print('     ' + x) for x in bad]; fails += len(bad); ctx.close()
  b.close()
r = subprocess.run([sys.executable, os.path.join(here, 'migration.py'), f, chrome], capture_output=True, text=True); print(r.stdout.strip() or r.stderr[-400:]); fails += r.returncode != 0
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
