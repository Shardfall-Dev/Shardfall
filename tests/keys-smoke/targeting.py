# Controls overhaul stages C8 + C9 (docs/design/CONTROLS_PROGRAMME.md, src/targeting.js): classic targeting and precast with
# Last Target, in the real built page. The owner brief's mage-PvP scenario (§19 scenario 2) and the audit's decisive test (§6):
#   commit a spell on A, select B, hold a harmful spell, press Last Target -> exactly one release at A, B stays selected;
#   Target Current -> at B; Target Self -> a mend on yourself keeps the hostile history; a harmful spell is never cast on yourself;
#   A gone, replaced under its old id, out of range or hidden -> nothing is released, no retargeting, the spell stays held;
#   cycling only selects (no attack, no release, no change to Last Target) and an armed swing keeps its own target.
#   offline: the game's own release (releaseHeld) is watched; online (simulated): the page's session is a stand-in (no server;
#   owSend is captured), so this proves which command a key sends, not what the server does with it.
# usage: python3 tests/keys-smoke/targeting.py Shardfall_vX.html [/path/to/chrome]   (tests/keys-smoke/run.py runs it too)
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
HARM, MEND = 'magery.05', 'magery.04'   # Arcane Arrow (living, harmful), Lesser Mend (friend)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate; k = pg.keyboard
    ev("o => __CC.quick(o)", {'name': 'Targeter', 'template': 'mage'}); pg.wait_for_timeout(1000)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    def key(c): k.press(c); pg.wait_for_timeout(120)
    # a quiet test ground: freeze the world's creatures (they would wander, flee or fight), two targets A and B beside the player
    ev("""() => { const S = __SF, P = S.P;
      for (const e of [...S.ents]) if (e.kind === 'mon' || e.kind === 'npc' || e.kind === 'ally' || e.kind === 'pet') S.rmEnt(e);
      const mk = (dx, dy, name) => { const m = S.spawnMon('rat', dx, dy); m.name = name; m.hp = m.max = 500; m.aggro = 0; m.state = 'idle'; m.target = null; m.speed = 0; return m; };
      window.__A = mk(2, 0, 'rat A'); window.__B = mk(3.5, 0, 'rat B');
      window.__hold = id => { P.prep = null; P.held = { sp: S.SF.SPELL[id], t0: S.GT, until: S.GT + S.SF.MAGERY.HOLD, rid: 1 }; P.spellReadyAt = 0; };
      window.__nm = e => e === __A ? 'A' : e === __B ? 'B' : e === P ? 'self' : e ? (e.name || '?') : null;
      setInterval(() => { for (const m of [__A, __B]) if (m && !m.gone) { m.target = null; m.state = 'idle'; } }, 50); }""")
    nm = lambda js: ev("() => __nm(" + js + ")")
    rel = lambda: ev("() => __SF.TG.asked.map(a => __nm(a.e))")   # the releases the targeting commands asked the game for
    rclear = lambda: ev("() => { __SF.TG.asked.length = 0; }")
    check(ev("() => typeof __SF.tgtRun === 'function' && __SF.kbDefs().some(d => d[0] === 'tgt:last')"), 'targeting commands are registered and listed in Key bindings')
    # --- cycling selects only ---
    ev("() => { __SF.P.sel = null; }"); key('q')
    check(nm('__SF.P.sel') == 'A', 'Q selects the nearest hostile first', nm('__SF.P.sel'))
    key('q'); check(nm('__SF.P.sel') == 'B', 'Q again: the next hostile', nm('__SF.P.sel'))
    key('Shift+Q'); check(nm('__SF.P.sel') == 'A', 'Shift+Q: the previous hostile', nm('__SF.P.sel'))
    check(not ev("() => __SF.P.armed") and ev("() => __SF.TG.last") is None and rel() == [], 'cycling never arms, releases or sets Last Target')
    # --- precast: commit A, select B, Last Target hits A once ---
    ev(f"() => __hold('{HARM}')"); key('t')
    check(rel() == ['A'] and ev("() => !__SF.P.held"), 'T (Target current) releases the held spell on the selection (A)', [rel(), ev("() => !!__SF.P.held")])
    check(nm('__SF.TG.last && __SF.TG.last.e') == 'A' and nm('__SF.TG.lastHostile && __SF.TG.lastHostile.e') == 'A', 'the release on A becomes Last Target and Last Hostile')
    key('q'); check(nm('__SF.P.sel') == 'B', 'Q moves the selection to B')
    check(nm('__SF.TG.last.e') == 'A', 'selecting B leaves Last Target on A')
    ev(f"() => __hold('{HARM}')"); rclear()
    k.down('d'); pg.wait_for_timeout(150); k.up('d'); pg.wait_for_timeout(80)   # keep moving: the spell stays held
    check(ev("() => !!__SF.P.held"), 'moving keeps the spell held')
    key('g'); check(rel() == ['A'], 'G (Last target) releases exactly once, at A', rel())
    check(nm('__SF.P.sel') == 'B', 'B stays selected after the Last Target release', nm('__SF.P.sel'))
    ev(f"() => __hold('{HARM}')"); rclear(); key('t')
    check(rel() == ['B'], 'T with B selected releases at B instead', rel())
    check(nm('__SF.TG.last.e') == 'B', 'and B becomes Last Target')
    # --- self: a mend on yourself keeps the hostile history; a harmful spell is never cast on yourself ---
    ev("() => { __SF.P.hp = Math.max(1, __SF.P.hp - 10); }"); ev(f"() => __hold('{MEND}')"); rclear(); key('Shift+G')
    check(rel() == ['self'], 'Shift+G releases a mend on yourself', rel())
    check(nm('__SF.TG.lastHostile.e') == 'B' and nm('__SF.TG.last.e') == 'B', 'healing yourself keeps Last Target and Last Hostile', [nm('__SF.TG.last.e'), nm('__SF.TG.lastHostile.e')])
    ev(f"() => __hold('{HARM}')"); rclear(); key('Shift+G')
    check(rel() == [] and ev("() => !!__SF.P.held"), 'Shift+G with a harmful spell: nothing on yourself, still held', rel())
    # --- G with nothing held selects the last target; Last Hostile / Previous selection ---
    ev("() => { __SF.P.held = null; __SF.P.sel = __A; }"); key('g')
    check(nm('__SF.P.sel') == 'B', 'G with nothing held selects the last target', nm('__SF.P.sel'))
    ev("() => __SF.tgtRun('prevsel')"); check(nm('__SF.P.sel') == 'A', 'Previous selection swaps back', nm('__SF.P.sel'))
    # --- invalid Last Target: never redirected, still held ---
    ev("() => { __SF.TG.last = { e: __A, scope: __SF.TG.last.scope }; __SF.P.sel = __B; }")
    ev("() => { __A.x = __SF.P.x + 30; }"); ev(f"() => __hold('{HARM}')"); rclear(); key('g')
    check(ev("() => __SF.TG.asked.every(a => !a.ok)") and ev("() => !!__SF.P.held") and nm('__SF.P.sel') == 'B', 'Last Target out of range: not released, still held, B still selected', [rel(), ev("() => __SF.LOG.slice(-1)[0].t")])
    ev("() => { __A.x = __SF.P.x + 3; __A.hidden = true; }"); rclear(); key('g')   # beyond 2.4 m: a hidden creature closer than that springs its ambush (game.js aiMon) and races the checks below
    check(rel() == [] and ev("() => !!__SF.P.held"), 'Last Target hidden: nothing released, still held', ev("() => [__SF.LOG.slice(-3).map(l => l.t), __SF.INPUT.trace.slice(-3), !!__SF.P.held, __SF.PANEL, __SF.SCREEN, __SF.CHAT.open]"))
    check(any('cannot see your last target' in t for t in ev("() => __SF.LOG.slice(-3).map(l => l.t)")), 'a hidden last target only says it cannot be seen', ev("() => __SF.LOG.slice(-3).map(l => l.t)"))
    ev("() => { __A.hidden = false; __SF.tgtCandidates('hostile'); }")
    ev("() => { __A.hidden = true; }"); check(not ev("() => __SF.tgtCandidates('hostile').includes(__A)"), 'a hidden creature is never listed by cycling'); ev("() => { __A.hidden = false; }")
    ev("() => { const S = __SF, id = __A.id; S.rmEnt(__A); const n = S.spawnMon('rat', 2, 0); n.id = id; n.name = 'impostor'; n.hp = n.max = 500; window.__N = n; }")
    rclear(); key('g')
    check(rel() == [] and ev("() => !!__SF.P.held") and nm('__SF.P.sel') == 'B', 'Last Target despawned and its id reused: nothing released, no retargeting', [rel(), ev("() => __SF.LOG.slice(-1)[0].t")])
    rclear(); key('t'); check(rel() == ['B'], 'Target current still works afterwards', rel())
    # --- an armed swing keeps its own target while the selection moves ---
    ev("() => { __SF.P.held = null; __SF.P.sel = __B; __SF.TG.cyc = null; }"); key('Space')
    check(ev("() => __SF.P.armed") and nm('__SF.P.armT') == 'B', 'Space arms on the selection (B)', [ev("() => __SF.P.armed"), nm('__SF.P.armT')])
    key('q'); check(nm('__SF.P.sel') != 'B' and nm('__SF.P.armT') == 'B' and ev("() => __SF.P.armed"), 'Q while armed moves the selection; the swing stays on B', [nm('__SF.P.sel'), nm('__SF.P.armT')])
    ev("() => __SF.toggleArm()")
    ev("() => __SF.TG.lastHostile = { e: __B, scope: __SF.TG.last.scope }"); ev("() => __SF.tgtRun('attacklast')")
    check(ev("() => __SF.P.armed") and nm('__SF.P.armT') == 'B', 'Attack last hostile arms on B through the ordinary attack', nm('__SF.P.armT'))
    ev("() => { if (__SF.P.armed) __SF.toggleArm(); }")
    # --- the indicator ---
    ev(f"() => __hold('{HARM}')"); pg.wait_for_timeout(350)
    txt = ev("() => { const e = document.getElementById('tgtcast'); return e && !e.hidden ? e.textContent : ''; }")
    check('Arcane Arrow' in txt and 'held' in txt and 'Last:' in txt and 'G' in txt, 'the prepared-spell indicator shows spell, time, last target and keys', txt)
    ev("() => { __SF.P.held = null; }")
    # --- the one you armed on runs off while another stands beside you (2026-12-26): hammering Attack goes to the one beside you ---
    ev("""() => { const S = __SF, P = S.P; const mk = (dx, name) => { const m = S.spawnMon('rat', dx, 0); m.name = name; m.hp = m.max = 500; m.aggro = 0; m.state = 'idle'; m.target = null; m.speed = 0; return m; };
      for (const e of [...S.ents]) if (e.kind === 'mon') S.rmEnt(e); window.__C = mk(2, 'rat C'); window.__D = mk(3.5, 'rat D'); P.sel = __C; P.armed = false; P.armT = null; }"""); pg.wait_for_timeout(1300); key('Space')
    key('Space'); check(ev("() => __SF.P.armed") and nm('__SF.P.armT') == 'rat C', 'hammering Attack keeps the attack on C while C is near', nm('__SF.P.armT'))
    ev("() => { __C.x = __SF.P.x + 12; }"); key('Space')
    check(ev("() => __SF.P.armed") and nm('__SF.P.armT') == 'rat D', 'C has run off: the next quick press goes to D beside you', nm('__SF.P.armT'))
    ev("() => { const P = __SF.P; P.sel = null; P.armed = false; P.armT = null; }")
    # ---------------- online (simulated session) ----------------
    ev("""() => { const S = __SF, P = S.P; window.__sent = [];
      const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      for (const e of [...S.ents]) if (e.kind === 'mon' || e.kind === 'pet') S.rmEnt(e);
      S.owStdOnw({ L: { ws, status: 'connected' }, nid: 1, charId: 'me', combat: true, items: true, magic: true, pets: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() });
      const add = o => { const e = Object.assign({ online: true, id: 1e6 + o.nid, sect: 0, hp: 50, max: 50, state: 'idle', buf: [] }, o); window.__ONW_R().set(e.nid, e); S.ents.push(e); return e; };
      window.__oA = add({ kind: 'mon', nid: 70, type: 'rat', name: 'rat oA', x: P.x + 2, y: P.y });
      window.__oB = add({ kind: 'mon', nid: 71, type: 'rat', name: 'rat oB', x: P.x + 3, y: P.y });
      window.__inn = add({ kind: 'remote', nid: 72, name: 'Innocent', noto: 'innocent', x: P.x, y: P.y + 2.5 });
      window.__red = add({ kind: 'remote', nid: 73, name: 'Redman', noto: 'murderer', x: P.x, y: P.y + 4 });
      window.__hid = add({ kind: 'remote', nid: 74, name: 'Sneak', noto: 'murderer', hid: true, x: P.x + 1, y: P.y + 1 });
      window.__gh = add({ kind: 'remote', nid: 75, name: 'Newbie', noto: 'innocent', gh: true, x: P.x - 2, y: P.y });
      __SF.TG.last = __SF.TG.lastHostile = __SF.TG.lastFriend = __SF.TG.prev = null; P.sel = null; P.armed = false; P.armT = null; }""".replace('window.__ONW_R()', '__SF.tgtRemotes()'))
    sent = lambda: ev("() => window.__sent.filter(m => m.type === 'cast' || m.type === 'target').map(m => m.type + ':' + (m.p.op || '') + ':' + (m.p.nid === undefined ? '' : m.p.nid))")
    sclear = lambda: ev("() => { window.__sent.length = 0; }")
    onm = lambda js: ev("() => { const e = " + js + "; return e === __oA ? 'A' : e === __oB ? 'B' : e === __inn ? 'inn' : e === __red ? 'red' : e === __gh ? 'gh' : e === __SF.P ? 'self' : e ? (e.name || '?') : null; }")
    hostile = ev("() => __SF.tgtCandidates('hostile').map(e => e.name)")
    check(hostile == ['rat oA', 'rat oB', 'Redman'], 'online: hostiles are wild creatures and reds/greys, never innocents, Greenhands or the hidden', hostile)
    sclear(); key('q'); key('q'); key('q')
    check(sent() == [] and onm('__SF.P.sel') == 'red', 'online: cycling sends nothing to the server', [sent(), onm('__SF.P.sel')])
    ev(f"() => {{ __SF.P.sel = __oA; __hold('{HARM}'); }}"); sclear(); key('t')
    check(sent() == ['cast:release:70'], 'online: T releases at the selection (A), one command', sent())
    ev("() => { __SF.P.sel = __oB; }"); ev(f"() => __hold('{HARM}')"); sclear(); key('g')
    check(sent() == ['cast:release:70'] and onm('__SF.P.sel') == 'B', 'online: G with B selected releases once at A; B stays selected', [sent(), onm('__SF.P.sel')])
    ev(f"() => __hold('{HARM}')"); sclear(); key('t')
    check(sent() == ['cast:release:71'], 'online: T releases at B', sent())
    ev(f"() => __hold('{MEND}')"); sclear(); key('Shift+G')
    check(sent() == ['cast:release:1'] and onm('__SF.TG.lastHostile.e') == 'B', 'online: Shift+G mends yourself; Last Hostile stays B', [sent(), onm('__SF.TG.lastHostile && __SF.TG.lastHostile.e')])
    ev(f"() => {{ __SF.P.sel = __inn; __hold('{HARM}'); }}"); sclear(); key('t')
    check(sent() == [] and ev("() => !!__SF.P.held"), 'online: a harmful spell on an innocent asks first (nothing sent, still held)', sent())
    key('t'); check(sent() == ['cast:release:72'], 'online: the second press confirms it', sent())
    ev(f"() => {{ __SF.P.sel = __gh; __hold('{HARM}'); }}"); sclear(); key('t'); key('t')
    check(sent() == [], 'online: a Greenhand is never harmed', sent())
    # the server's swing is on a creature gone out of sight: hammering Attack asks for the one beside you
    ev("() => { const P = __SF.P, B = __oB; window.__bx = [B.x, B.y]; B.x = P.x + 1; B.y = P.y; P.war = true; P.armed = true; P.armT = null; P.sel = null; }"); sclear(); key('Space'); ev("() => { __SF.P.armed = true; }"); key('Space')
    check('target::71' in sent() and onm('__SF.P.sel') == 'B', 'online: the armed one is out of sight: hammering Attack goes to the one beside you', [sent(), onm('__SF.P.sel')])
    ev("() => { const P = __SF.P; [__oB.x, __oB.y] = __bx; P.armed = false; P.armT = null; }"); sclear()
    # invalid Last Target online: A leaves view, then its nid comes back as someone else
    ev("() => { __SF.TG.last = { e: __oA, scope: __SF.TG.last.scope }; __SF.P.sel = __oB; __SF.tgtRemotes().delete(70); }")
    ev(f"() => __hold('{HARM}')"); sclear(); key('g')
    check(sent() == [] and ev("() => !!__SF.P.held") and onm('__SF.P.sel') == 'B', 'online: Last Target gone: nothing sent, still held, B still selected', [sent(), ev("() => __SF.LOG.slice(-1)[0].t")])
    ev("() => { const n = Object.assign({}, __oA, { name: 'newcomer' }); __SF.tgtRemotes().set(70, n); __SF.ents.push(n); }")
    sclear(); key('g')
    check(sent() == [], 'online: Last Target id reused by a newcomer: nothing sent', sent())
    ev("() => { __SF.P.held = null; __SF.owStdOnw(null); }")
    check(not errs, 'no page errors', errs[:3])
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
