# Living World part 2 (src/roadlife.js, shared/roadlife.js) in the built game (Playwright + Chrome): a town crier in every town calls
# the hour and the realm's news in earshot; the travelling bards stand where the world clock says (at a venue or on the road, the same
# roads the server is given) and sing in earshot; random encounters come in out of sight on wild ground, by the cell's danger, with
# the starter grounds' rule (no brigands, single starter-fair beasts by Abeerdoom); they leave once out of sight, their beasts are
# never saved and their people never come back from the dead; ?roadlife=off leaves it all out.
# usage: python3 tests/world-smoke/roadlife.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
argv = sys.argv[1:]; shots = None
if '--shots' in argv: i = argv.index('--shots'); shots = argv[i + 1]; argv = argv[:i] + argv[i + 2:]
args = [a for a in argv if not a.startswith('--')]
f = os.path.abspath(args[0]); chrome = args[1] if len(args) > 1 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
def boot(b, q='', vp=None):
  pg = b.new_page(viewport=vp or {'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f + q); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(500)
  pg.evaluate("() => { const S = __SF; let n = 0; while (S.RLG.jobs.length && n++ < 4000) S.update(.05); }")
  return pg, errs
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  off, eo = boot(b, '?roadlife=off')
  r0 = off.evaluate("() => ({ n: __SF.ents.filter(e => e.rl).length, saved: Object.keys(__SF.saveData ? __SF.saveData() || {} : {}).length })")
  check(r0['n'] == 0, '?roadlife=off: no criers, bards or passers-by', r0)
  pg, errs = boot(b)
  # the cast: a crier in every town, the bards, their roads searched (a little each step) and the same as the server's export
  c = pg.evaluate("""() => { const S = __SF, R = S.RLG; const ex = __ONLINE.worldSource().roadlife();
    return { criers: R.criers.map(e => e.rl.crier).sort(), bards: R.bards.map(e => e.name), roads: Object.keys(R.roads).length, same: JSON.stringify(ex.roads) === JSON.stringify(R.roads) && JSON.stringify(ex.venues) === JSON.stringify(R.venues),
      grid: R.grid.codes.filter(Boolean).length, ids: R.bards.concat(R.criers).map(e => e.actorId) } }""")
  check(set(c['criers']) >= {'abeerdoom', 'mynoc', 'vespar', 'skara', 'moonglen'}, 'a town crier in every town: ' + ', '.join(c['criers']))
  check(len(c['bards']) >= 4, '%d travelling bards (%s)' % (len(c['bards']), ', '.join(x.split(',')[0] for x in c['bards'])))
  check(c['roads'] >= 10 and c['same'], 'the bards\' %d roads, searched in the game, are the ones exported for the server' % c['roads'], c)
  check(c['grid'] > 300 and all(c['ids']), '%d encounter cells; every crier and bard has a stable actor id' % c['grid'], c['ids'])
  # bards follow the clock: at every hour, where RL.bardAt says (a venue, or the right point of the right road)
  bd = pg.evaluate("""() => { const S = __SF, out = []; for (let k = 0; k < 30; k++) { S.WS.clock.setHour(S.GT, (k * 1.37) % 24); S.update(.05); const h = S.RL.absHours(S.WS.clock.dayAt(S.GT), S.WS.clock.hourAt(S.GT));
      for (const e of S.RLG.bards) { const p = S.rlBardPos(e.rl.bard, h); out.push(p ? Math.hypot(p.x - e.x, p.y - e.y) : -1); } }
    const el = S.RLG.bards.find(e => e.rl.bard.id === 'elsbet'); let h0 = 9; for (let k = 0; k < 400; k++) { const a = S.RL.bardAt(el.rl.bard, 9 + k * .05); if (a.phase === 'road' && a.i === 1 && a.f > .3) { h0 = 9 + k * .05; break; } }
    S.WS.clock.setHour(S.GT, h0 % 24); S.update(.05); const x0 = el.x, y0 = el.y; for (let i = 0; i < 40; i++) S.update(.05);
    return { off: Math.max(...out), missing: out.filter(v => v < 0).length, walked: Math.hypot(el.x - x0, el.y - y0), phase: el.rl.phase, town: el.town } }""")
  check(bd['missing'] == 0 and bd['off'] < .05, 'the bards stand where the world clock puts them (worst %.3f m over 30 hours)' % bd['off'], bd)
  check(bd['phase'] == 'road' and 2 < bd['walked'] < 8, 'Elsbet walks the cart road between Mynoc and Vespar (%.1f m in 2 s, bound for %s)' % (bd['walked'], bd['town']), bd)
  # a bard sings in earshot; a crier calls the hour, and then the news
  cr = pg.evaluate("""() => { const S = __SF, P = S.P, e = S.RLG.criers.find(o => o.rl.crier === 'abeerdoom'); S.WS.clock.setHour(S.GT, 13); P.x = e.x + 3; P.y = e.y + 1;
    const lines = []; const grab = () => { if (e.say && lines[lines.length - 1] !== e.say.t) lines.push(e.say.t); };
    S.WS.bus.emit('CampCleared', { camp: 'brigands', x: 1600, y: 600, detail: {} }); S.update(.05);
    for (let i = 0; i < 20 * 130; i++) { S.update(.05); grab(); }
    const bard = S.RLG.bards.find(o => o.rl.bard.id === 'merrow'), sung = []; S.WS.clock.setHour(S.GT, 9.5); S.update(.05); P.x = bard.x + 2; P.y = bard.y + 1.5;
    for (let i = 0; i < 20 * 40; i++) { S.update(.05); if (bard.say && sung[sung.length - 1] !== bard.say.t) sung.push(bard.say.t); }
    return { lines, sung, news: S.RLG.news.map(n => n.k), talk: (S.talk(e), e.say && e.say.t) } }""")
  check(any(l.startswith('Oyez!') and 'Abeerdoom' in l for l in cr['lines']), 'the Abeerdoom crier calls the hour: ' + (cr['lines'][0] if cr['lines'] else '-'), cr['lines'])
  check(any('cleared' in l for l in cr['lines']) and 'camp' in cr['news'], 'and the news of a cleared camp, off the world\'s event bus', cr['lines'])
  check(len(cr['sung']) >= 2, 'Merrow Quill sings in earshot: ' + ' | '.join(cr['sung'][:2]), cr)
  check(bool(cr['talk']), 'talking to the crier gives the latest news: ' + str(cr['talk']))
  # QA III #506 (J): a facing is not a floor. A listener hears a crier or a bard whichever way either of them faces (as on the server)
  fc = pg.evaluate("""() => { const S = __SF, P = S.P, e = S.RLG.criers.find(o => o.rl.crier === 'abeerdoom'), out = [];
    S.WS.clock.setHour(S.GT, 11); for (const [es, ps] of [[0, 4], [2, 6], [5, 1], [3, 3]]) { P.x = e.x + 2.5; P.y = e.y + 2; e.say = null; e.rl.said = -1; e.sect = es; P.sect = ps;
      S.RLG.criers.forEach(o => { if (o !== e) o.rl.said = Math.floor(S.GT / S.RL.CRY.every); }); S.update(.05); out.push(!!(e.say && e.say.t)); }
    return out }""")
  check(all(fc), 'the crier is heard whichever way he and the listener face (%d of %d facings)' % (sum(fc), len(fc)), fc)
  if shots:
    os.makedirs(shots, exist_ok=True)
    pg.evaluate("() => { const S = __SF, P = S.P, e = S.RLG.criers.find(o => o.rl.crier === 'abeerdoom'); S.WS.clock.setHour(S.GT, 11); P.x = e.x + 2.5; P.y = e.y + 2; S.update(.05); e.rl.said = -1; S.RLG.criers.forEach(o => o.rl.said = Math.floor(S.GT / S.RL.CRY.every)); e.rl.said = -1; S.update(.05); S.render && S.render(); }")
    pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(shots, 'crier_abeerdoom.png'))
  # encounters: stand in far wild cells until the roll brings some; what came, where, and that it leaves
  en = pg.evaluate("""() => { const S = __SF, P = S.P, g = S.RLG.grid, kinds = {}, where = []; let prot = 0, near = 0;
    S.WS.clock.setHour(S.GT, 11); const cells = []; for (let i = 0; i < g.codes.length; i++) { const c = S.RL.decode(g.codes[i]); if (c && !c.starter) cells.push(i); }
    for (let k = 0; k < 60; k++) { const i = cells[(k * 53) % cells.length], cx = i % g.w, cy = Math.floor(i / g.w); P.x = cx * 48 + 24.5; P.y = cy * 48 + 24.5; if (!S.canStand(P, P.x, P.y) || S.protAt(Math.floor(P.x), Math.floor(P.y))) continue;
      S.RLG.rolled.clear(); S.RLG.thinkAt = 0; S.update(.05);
      for (const E of S.RLG.enc) { kinds[E.kind] = (kinds[E.kind] || 0) + 1; for (const m of E.members) { const d = Math.hypot(m.x - P.x, m.y - P.y); where.push(Math.round(d)); if (d < 17) near++; if (S.protAt(Math.floor(m.x), Math.floor(m.y))) prot++; } }
      for (const E of S.RLG.enc) for (const m of E.members) S.rmEnt(m); S.RLG.enc = []; }
    return { kinds, n: where.length, min: Math.min(...where), max: Math.max(...where), near, prot } }""")
  check(len(en['kinds']) >= 4 and sum(en['kinds'].values()) >= 12, 'encounters on wild ground: ' + json.dumps(en['kinds']), en)
  check(en['near'] == 0 and en['prot'] == 0, 'they come in out of sight (%d-%d m off) and never on town ground' % (en['min'], en['max']), en)
  st = pg.evaluate("""() => { const S = __SF, P = S.P, g = S.RLG.grid, out = { kinds: {}, hostile: [] }; const cells = []; for (let i = 0; i < g.codes.length; i++) { const c = S.RL.decode(g.codes[i]); if (c && c.starter) cells.push(i); }
    for (let k = 0; k < 80; k++) { const i = cells[(k * 29) % cells.length], cx = i % g.w, cy = Math.floor(i / g.w); P.x = cx * 48 + 24.5; P.y = cy * 48 + 24.5; if (!S.canStand(P, P.x, P.y) || S.protAt(Math.floor(P.x), Math.floor(P.y))) continue;
      S.RLG.rolled.clear(); S.RLG.thinkAt = 0; S.skipGT(150); S.update(.05);
      for (const E of S.RLG.enc) { out.kinds[E.kind] = (out.kinds[E.kind] || 0) + 1; const mons = E.members.filter(m => m.kind === 'mon'); if (E.kind === 'bandits' || (E.kind === 'pack' && (mons.length > 1 || !S.RL.STARTER_FAIR.includes(mons[0].type)))) out.hostile.push(E.kind + ':' + mons.map(m => m.type)); }
      for (const E of S.RLG.enc) for (const m of E.members) S.rmEnt(m); S.RLG.enc = []; }
    return out }""")
  check(not st['hostile'] and sum(st['kinds'].values()) >= 3, 'Abeerdoom\'s starter grounds: only peaceful kinds and single starter-fair beasts ' + json.dumps(st['kinds']), st)
  # one encounter lived through: pilgrims walk on and talk; a pack's beasts are never saved; dead passers-by stay dead; all leave unseen
  lv = pg.evaluate("""() => { const S = __SF, P = S.P, g = S.RLG.grid; let cell = null;
    for (let i = 0; i < g.codes.length && !cell; i++) { const c = S.RL.decode(g.codes[i]); if (!c || c.starter || c.band < 2) continue; const x = (i % g.w) * 48 + 24.5, y = Math.floor(i / g.w) * 48 + 24.5; if (S.canStand(P, x, y) && !S.protAt(Math.floor(x), Math.floor(y))) cell = [i % g.w, Math.floor(i / g.w), x, y, g.codes[i]]; }
    const [cx, cy, x, y, code] = cell; P.x = x; P.y = y; const want = k => { for (let s = 0; s < 5000; s++) { const r = S.RL.encRoll(code, cx, cy, s); if (r && r.kind === k) return r; } };
    const E1 = S.rlEncStart(want('pilgrims'), cx, cy), f0 = E1.members[0], d0 = Math.hypot(f0.x - E1.goal.x, f0.y - E1.goal.y);
    const victim = E1.members[1]; S.npcDies(victim, null); const deadKept = S.NPCD.dead.includes(victim); S.update(.05); const deadAfter = S.NPCD.dead.includes(victim);
    const E2 = S.rlEncStart(want('herd'), cx, cy);   // a herd: its beasts are creatures like a pack's, and leave the pilgrims be
    P.x = f0.x + 3; P.y = f0.y + 2; const said = []; for (let i = 0; i < 20 * 25; i++) { S.update(.05); if (f0.say && said[said.length - 1] !== f0.say.t) said.push(f0.say.t); }
    const d1 = Math.hypot(f0.x - E1.goal.x, f0.y - E1.goal.y), saved = JSON.stringify(S.ecoSave()), beastIds = E2.members.map(m => m.actorId);
    P.x = 92.5; P.y = 304.5; for (const E of S.RLG.enc) E.t0 -= S.RL.ENC.life + 1; for (const m of E2.members) { m.target = null; m.state = 'idle'; } for (let i = 0; i < 30; i++) S.update(.05);
    return { d0, d1, said, notSaved: beastIds.every(id => !saved.includes(id)), deadKept, deadAfter, left: S.RLG.enc.length, gone: E1.members.concat(E2.members).every(m => m.gone) } }""")
  check(lv['d1'] < lv['d0'] - 5 and lv['said'], 'pilgrims walk on towards the shrine (%.0f → %.0f m) and talk: %s' % (lv['d0'], lv['d1'], lv['said'][:1]), lv)
  check(lv['notSaved'], 'an encounter\'s beasts are never in the save')
  check(lv['deadKept'] and not lv['deadAfter'], 'a passer-by killed on the road stays dead (not brought home by the returns)', lv)
  check(lv['left'] == 0 and lv['gone'], 'out of sight and out of time, the encounters leave', lv)
  # a save and reload: nothing of this is saved, the cast is back and the bards are where the clock says
  rl = pg.evaluate("""() => { const S = __SF; S.save(); const raw = JSON.stringify(localStorage); return { rl: /"rl"|roadlife/.test(raw), n: S.RLG.bards.length } }""")
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(600)
  rl2 = pg.evaluate("() => ({ n: __SF.RLG.bards.length, c: __SF.RLG.criers.length, P: !!__SF.P })")
  check(not rl['rl'] and rl2['n'] == rl['n'] and rl2['c'] >= 6, 'nothing of it in the save; after a reload the criers and bards are back', [rl, rl2])
  check(not errs and not eo, 'no page errors', errs + eo)
  b.close()
print('roadlife: %s' % ('ok' if not fails else '%d FAILED' % fails)); sys.exit(1 if fails else 0)
