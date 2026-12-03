# B03-012 + stairs (Batch 03 Stage 4): a quest or counter button does nothing once its giver is asleep, downed, gone or out of reach
# (and the panel closes), and pets taking the stairs with you land on separate spots instead of one stack.
# usage: python3 tests/npc-avail-smoke/run.py Shardfall_vX.Y.html [/path/to/chrome]
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
SCRIPT = """() => { const S = __SF, P = S.P, out = {};
  const ids = Object.keys(S.GQD).filter(id => !S.GQD[id].after && S.gq(id).s === 'none');
  let q = null, n = null;
  for (const id of ids) { const d = S.GQD[id]; const c = S.ents.find(e => e.kind === 'npc' && !e.gone && e.role === d.npc && (!d.town || e.town === d.town) && (!d.giver || (e.name || '').startsWith(d.giver))); if (c) { q = id; n = c; break; } }
  out.found = !!q; if (!q) return out;
  const res = {};
  const run = (name, setup, undo) => { setup(); P.x = n.x + 1; P.y = n.y; P.ghost = false; P.talkTo = n; S.ACT.gqacc({ q }); res[name] = S.gq(q).s; undo(); const g = S.gq(q); if (g.s !== 'none') { g.s = 'none'; g.p = []; } };
  // make sure skill requirement would be met: raise the skill so only availability blocks acceptance
  const d = S.GQD[q]; if (P.skills[d.skill]) P.skills[d.skill].v = Math.max(P.skills[d.skill].v, d.min);
  run('control', () => {}, () => {});
  run('downed', () => { n.downed = true; }, () => { n.downed = false; });
  run('asleep', () => { n.life = n.life || {}; n.life._o = [n.life.doing, n.life.goal]; n.life.doing = 'sleep'; n.life.goal = { act: 'sleep' }; }, () => { n.life.doing = n.life._o[0]; n.life.goal = n.life._o[1]; });
  run('npcDead', () => { n.npcDead = true; }, () => { n.npcDead = false; });
  out.res = res; return out; }"""
STAIRS = """() => { const S = __SF, P = S.P, out = {};
  const s = S.STAIRS.find(o => true); out.stairs = !!s; if (!s) return out;
  for (const e of S.ents.slice()) if (e.kind === 'pet') S.ents.splice(S.ents.indexOf(e), 1);
  P.x = s.x + .5; P.y = s.y + .5; const pets = [];
  for (let i = 0; i < 4; i++) { const e = { kind: 'pet', type: 'boar', name: 'boar', x: P.x + .3 * i, y: P.y + 1, hp: 10, max: 10, state: '', home: { x: P.x, y: P.y }, order: 'follow', slots: 1, target: null, id: 97100 + i }; S.ents.push(e); pets.push(e); }
  P.stairCd = 0; S.update(0.05);
  out.moved = Math.hypot(P.x - (s.x + .5), P.y - (s.y + .5)) > 3; out.followed = pets.every(e => Math.hypot(e.x - P.x, e.y - P.y) < 4);
  let min = 9; for (let i = 0; i < pets.length; i++) for (let j = i + 1; j < pets.length; j++) min = Math.min(min, Math.hypot(pets[i].x - pets[j].x, pets[i].y - pets[j].y));
  out.minGap = min; out.spread = min >= .3; return out; }"""
errs = []; fails = 0
def chk(name, ok):
  global fails; fails += not ok; print(('ok   ' if ok else 'FAIL ') + name)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1280, 'height': 720})
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'tamer'}); pg.wait_for_timeout(1200)
  out = pg.evaluate(SCRIPT); print(out)
  chk('giver found', out.get('found') is True)
  r = out.get('res', {})
  chk('control: accept works beside an awake giver', r.get('control') == 'active')
  for k in ['downed', 'asleep', 'npcDead']: chk(k + ': accept refused', r.get(k) == 'none')
  out2 = pg.evaluate(STAIRS); print(out2)
  chk('stairs found and taken', out2.get('stairs') is True and out2.get('moved') is True)
  chk('pets followed', out2.get('followed') is True)
  chk('pets do not stack on the stairs', out2.get('spread') is True)
  for e in errs: fails += 1; print('FAIL page error: ' + e)
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
