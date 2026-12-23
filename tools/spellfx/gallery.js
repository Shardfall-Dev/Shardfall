#!/usr/bin/env node
/* Spell gallery (dev tool, never shipped): casts every Magery spell in the real built game on the trailer harness's virtual clock and
   saves the same moments of each (casting, in flight, landing, after) so two builds can be compared picture by picture.
     node tools/spellfx/gallery.js --out DIR [--only 05,18,30] [--hour 14] [--build Shardfall_vX.Y.html] [--phone]
     python3 tools/spellfx/sheet.py DIR            → DIR/sheet_NN.jpg, one row per spell
   Needs what tools/trailer needs (node 22, playwright, Chromium). Drawing only is looked at: the caster has every spell and full skill. */
const fs = require('fs'), path = require('path'), { Cap } = require('../trailer/lib/capture');
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true); };
(async () => {
  const out = arg('out', '/tmp/spell-gallery'), only = arg('only', '') ? String(arg('only')).split(',') : null, fps = 30; fs.mkdirSync(out, { recursive: true });
  const c = await Cap.open({ preset: arg('phone', false) ? 'phone' : 'hd', fps, build: arg('build', undefined) });
  await c.newHero({ name: 'Tess', template: 'mage' }); await c.seed(7);
  const run = async sec => c.eval(`for (let i = 0; i < ${Math.max(1, Math.round(sec * fps))}; i++) { const f = window.__GAL && __GAL.foe; if (f) { f.x = f.home.x; f.y = f.home.y; f.state = 'idle'; f.target = null; f.path = null; } __TR.tick(${1000 / fps}); }`);
  await c.eval(() => { const S = __SF, P = S.P, SF = S.SF, MG = SF.MAGERY;
    for (let k = 0; k < 400; k++) { const x = 120 + (k % 20) * 3, y = 270 + Math.floor(k / 20) * 3; let ok = true; for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) if (S.BLK[S.tAt(x + dx, y + dy)] || S.tAt(x + dx, y + dy) === S.T.WA || S.nodeAt(x + dx, y + dy)) ok = false; if (ok && !S.protAt(x, y)) { P.x = x + .5; P.y = y + .5; break; } }
    Object.assign(P.base, { str: 60, dex: 40, int: 100 }); P.int = 100; P.skills.magery.v = 1000; P.skills.evaluatingintelligence.v = 1000; P.skills.meditation.v = 1000;
    const book = P.pack.items.find(i => i.id === 'spellbook'); book.spells = MG.SPELLS.map(s => s.id); for (const r of Object.keys(MG.REAGENTS)) SF.addItem(P.pack, SF.newItem(r, 200));
    for (let dx = -9; dx <= 9; dx++) for (let dy = -9; dy <= 9; dy++) { const t = S.tAt(Math.floor(P.x) + dx, Math.floor(P.y) + dy); if (t !== S.T.G && t !== S.T.WA) S.tSet(Math.floor(P.x) + dx, Math.floor(P.y) + dy, S.T.G); }   // an open lawn
    S.setRng(() => .5); S.update(.01); window.__GAL = { home: { x: P.x, y: P.y }, nid: 95000 }; });
  await c.hour(+arg('hour', 14)); await c.settle(40, 80);
  for (let i = 0; i < 60 && !(await c.eval(() => __SF.VFX.pxReady)); i++) await c.settle(6, 60);
  const ids = await c.eval(() => __SF.SF.MAGERY.SPELLS.map(s => ({ id: s.id, n: s.n, prep: s.prep, delay: s.delay || 0, tgt: s.tgt, hostile: !!s.hostile, effect: s.effect, circle: s.circle })));
  const meta = [];
  for (const sp of ids) { const key = sp.id.slice(-2); if (only && !only.includes(key)) continue;
    sp.hour = +arg('hour', 14); const info = await c.eval(sp => { const S = __SF, P = S.P, G = window.__GAL, SF = S.SF;   // a clean stage: nobody but the caster and one still foe
      for (const e of S.ents.slice()) if (e !== P && (e.kind === 'mon' || e.kind === 'pet' || e.summon || e.kind === 'npc' || e.kind === 'corpse')) { e.gone = true; const j = S.ents.indexOf(e); if (j >= 0) S.ents.splice(j, 1); }
      S.FX.length = 0; S.EFX.length = 0; S.skipGT(60); S.WS.clock.setHour(S.GT, sp.hour); P.x = G.home.x; P.y = G.home.y; P.mg = {}; P.ward = 0; P.hidden = false; P.held = null; P.prep = null; P.spellReadyAt = 0; P.mana = 300; P.hp = SF.maxHp(P); P.poison = null; P.rooted = 0; P.facing = undefined;
      const type = S.MON.orc ? 'orc' : 'boar', d = S.MON[type]; G.foe = { kind: 'mon', type, name: d.n, x: P.x + 2.5, y: P.y - 2.5, hp: 5000, max: 5000, state: 'idle', home: { x: P.x + 2.5, y: P.y - 2.5 }, sect: 0, ward: 0, id: G.nid++, speed: 0, _gal: 1 };
      d.dmg = [0, 0]; d.aggro = 0; S.ents.push(G.foe); S.castSlot(sp.id); return { prep: P.prep ? P.prep.t1 - S.GT : 0 }; }, sp);
    await run(.1); const shots = [], grab = async tag => { const f = `${key}_${tag}.jpg`; await c.grab(path.join(out, f)); shots.push(f); };
    await run(Math.max(.1, info.prep * .8 - .1)); await grab('1cast'); await run(info.prep * .2 + .15);
    const how = await c.eval(sp => { const S = __SF, P = S.P, G = window.__GAL, f = G.foe, pt = { x: f.x, y: f.y }; let r = false, t = null;
      if (P.held) { for (const cand of sp.tgt === 'self' ? [P] : sp.hostile || sp.tgt === 'anchor' ? [f, pt, P] : [P, f, pt]) { try { r = S.releaseHeld(cand, {}); } catch (e) { r = false; } if (r) { t = cand; break; } } }
      if (!r) { P.held = null; t = sp.hostile ? f : sp.tgt === 'self' || sp.tgt === 'friend' || sp.tgt === 'living' ? P : pt; S.VFX.land(S.SF.SPELL[sp.id], t, P); }
      f.state = 'idle'; f.target = null; f.x = f.home.x; f.y = f.home.y; return { real: !!r, on: t === P ? 'self' : t === f ? 'foe' : 'ground', a: S.screenOf(P), b: S.screenOf(f), dpr: S.DPR }; }, sp);
    if (sp.delay) { await run(sp.delay * .55); await grab('2fly'); await run(sp.delay * .45); } else shots.push(null);
    await run(.1); await grab('3land'); await run(.2); await grab('4land'); await run(.4); await grab('5after'); await run(.8); await grab('6after');
    meta.push(Object.assign({ key, shots }, sp, how)); console.log(key, sp.n, how.real ? 'cast' : 'look only', how.on);
  }
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ build: c.build, sha: c.sha, dsf: c.pr.dsf, errors: c.errors.slice(0, 10), spells: meta }));
  if (c.errors.length) console.log('PAGE ERRORS', c.errors.slice(0, 5)); await c.close();
})().catch(e => { console.error(e); process.exit(1); });
