/* ================= WORLD EFFECTS (WFX): work, places, weather and events =================
   What fights and spells are to src/spellfx.js, this is to everything else: chips off a rock face, sawdust, hammer sparks, steam and
   brews, splashes, doors and chests, snares, fountains and foam, leaves and fireflies, feast rockets (docs/art/EFFECTS_AUDIT.md, lane B).
   Presentation only: it reads the game and never changes it, uses no game random numbers and sends nothing.
   Pictures: src/pixelfx-art-world.js (tools/pixelfx/sheets/world.mjs), drawn with VFX.pxLoop. How it is told:
     · WFX.heard(ev, at): the first line of snd() and sndAt(). An action's sound and its picture come from the same call, offline and
       online alike, also with the sound off. EV below says which sound means what;
     · WFX.frame(g, vis, view): once a frame from render(), between the ground and the people. It draws what lies on the ground or the
       water, hands standing effects to the depth sort, and strikes the blows of work in progress (P.task, townsfolk at work);
     · WFX.after(g): once a frame after the night is laid over the scene: fireflies and rockets, which shine by themselves;
     · a few direct calls where no sound tells enough: trap, built, camp, gleam, standards.
   Rank (VFX.px pri): crafts, gathering and scenery are 0: none when frames run long or with Options > Reduced effects; traps are 3 and
   the light over a won standard or a finished quest 2. At most MAX at once. ?fx=old draws none of it. */
const WFX = (() => {
  const L = [], MAX = 26, FAR = 17, A = typeof PXART !== 'undefined' ? PXART : {};
  let seed = 0x51f15e, S = null, P0 = null, sv = { t: -9, x: 0, y: 0, shore: [], trees: [], fount: [], wrecks: [] }, workT = 0, taskT = null, strike = -1, stairAt, rareT = 0, cast = null, toilT = 0;
  const rn = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), pick1 = a => a[Math.floor(rn() * a.length)];
  const hs = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 2147483647) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const less = () => SETTINGS.fx === 'reduced', slow = () => VFX.dens < (less() ? .3 : .6), quiet = () => less() || slow();   // quiet: nothing of rank 0
  const near = (x, y, r) => !!P && Math.hypot(x - P.x, y - P.y) < (r || FAR) && levelAt(Math.floor(x), Math.floor(y)) === levelAt(Math.floor(P.x), Math.floor(P.y));
  const seen = (x, y) => { const b = insideBuild(x, y); return !b || b === insideBuild(P.x, P.y); };   // under somebody else's roof: not drawn
  /* one effect at a place. o: z px up, sc, flip, delay (s), pri, d: depth (default: just in front of what stands there) */
  function play(k, x, y, o) {
    if (!P || !A[k]) return null; o = o || {}; const pri = o.pri || 0; if (!Number.isFinite(x) || !Number.isFinite(y) || !near(x, y)) return null;
    if (pri < 1 && (quiet() || VFX.pxCount > 30)) return null;
    if (L.length >= MAX * (slow() ? .5 : 1)) { const j = L.findIndex(e => e.pri < pri); if (j < 0) return null; L.splice(j, 1); }
    VFX.pxHas(k); const e = { k, x, y, z: o.z || 0, sc: o.sc || 1, flip: !!o.flip, t0: GT + (o.delay || 0), born: GT, dur: A[k].n / A[k].fps, pri, d: o.d === undefined ? x + y + .3 : o.d, on: false }; L.push(e); return e;
  }
  const draw = (g, k, X, Y, sc, flip, age) => {   // frame of sheet k at `age` seconds
    const ph = -(GT - age) * A[k].fps; if (!flip) return VFX.pxLoop(g, k, X, Y, sc, ph + 1e-4);
    g.save(); g.translate(Math.round(X), 0); g.scale(-1, 1); const ok = VFX.pxLoop(g, k, 0, Y, sc, ph + 1e-4); g.restore(); return ok;
  };
  const drawOne = (g, e) => draw(g, e.k, SX(e.x, e.y), SY(e.x, e.y) - e.z, e.sc, e.flip, GT - e.t0);
  function due(e) {   // still going, begun, and its sheet ready (a sheet asked for the first time takes a moment: the effect waits for it)
    if (GT < e.t0) return 0; if (!e.on) { if (!VFX.pxHas(e.k)) { if (GT - e.born > 1.2) return -1; e.t0 = GT; return 0; } e.on = true; } return GT - e.t0 >= e.dur ? -1 : 1;
  }

  /* ----- work: one stroke of each kind (from: the worker, for which way things fly) ----- */
  const BEAT = {
    mine(x, y, f) { play('w_stone', x, y, { z: 10, flip: f, d: x + y + 1.3, sc: 1.25 }); },
    chop(x, y, f) { play('w_wood', x, y, { z: 12, flip: f, d: x + y + 1.3, sc: 1.25 }); if (rn() < .5) play('w_leaves', x, y, { z: 52, d: x + y + 1.4 }); },
    dig(x, y, f) { play('w_earth', x, y, { flip: f, sc: 1.25 }); },
    pick(x, y) { play('w_leaves', x, y, { d: x + y + 1.2 }); },
    carve(x, y, f, e) { const s = VFX.shed(e || { kind: 'corpse' }); if (s) VFX.px(s === 'blood' ? (SETTINGS.gore === 'reduced' ? 'water_a' : 'blood_a') : s + '_a', x, y, { z: -24, sc: 1.3, flip: f, pri: 0 }); },
    float(x, y) { play('w_ripple', x, y, { d: x + y - 2 }); },
    splash(x, y) { play('w_splash', x, y, { sc: .8 }); },
    smith(x, y, f) { play('w_sparks', x, y, { z: 22, flip: f, sc: 1.3, d: x + y + 1.5 }); },
    smelt(x, y) { play('w_embers', x, y, { z: 22, d: x + y + 1.5 }); },
    saw(x, y, f) { play('w_shave', x, y, { z: 20, flip: f, d: x + y + 1.5, sc: 1.25 }); },
    cook(x, y) { play('w_steam', x, y, { z: 22, sc: 1.2, d: x + y + 1.5 }); },
    brew(x, y) { play(rn() < .5 ? 'w_brew' : 'w_brew2', x, y, { z: 34, d: x + y + 1.5 }); },
    sew(x, y, f) { play('w_thread', x, y, { flip: f, z: 4 }); },
    fine(x, y, f) { play('w_sparks', x, y, { z: 20, flip: f, d: x + y + 1.5 }); },
    write() { },
  };
  const STN = { smith: ['anvil', 'forge'], smelt: ['forge'], saw: ['bench'], fine: ['bench'], cook: ['fire'], brew: ['still'] };
  function beat(kind, x, y, flip, e) { if (BEAT[kind] && near(x, y)) BEAT[kind](x, y, !!flip, e); }
  /* where somebody's craft happens: the station beside them, else their hands */
  function benchOf(e, kind) {
    const ks = STN[kind]; let b = null, bd = 3.4; if (ks) for (const s of STATIONS) if (ks.includes(s.k)) { const d = Math.hypot(s.x + .5 - e.x, s.y + .5 - e.y) + ks.indexOf(s.k) * .5; if (d < bd) { bd = d; b = s; } }
    if (b) return { x: b.x + .5, y: b.y + .5, hands: false }; const h = headingOf(e); return { x: e.x + h[0] * .35, y: e.y + h[1] * .35, hands: true };
  }
  function craftBeat(e, kind) {
    const p = benchOf(e, kind), f = (e.x - e.y) > (p.x - p.y); if (!seen(p.x, p.y)) return;
    if (!p.hands || !STN[kind]) { if (kind === 'sew') play('w_thread', p.x, p.y, { z: 32, flip: f, d: e.x + e.y + .5 }); else beat(kind, p.x, p.y, f); }
    else beat(kind, p.x, p.y, f);
  }
  const SKILL = { blacksmithy: 'smith', carpentry: 'saw', bowcraft: 'saw', tinkering: 'fine', alchemy: 'brew', cooking: 'cook', tailoring: 'sew', inscription: 'write', cartography: 'write' };
  const kindOf = r => !r ? 'saw' : recipeCat(r) === 'Smelt' ? 'smelt' : SKILL[r.skill] || (r.station === 'anvil' ? 'smith' : 'saw');

  /* ----- your own work in progress: strokes at fixed parts of the task, so the sounds can keep time (WFX.beat's list) ----- */
  const PART = { mining: [.35, .7], lumberjacking: [.35, .7], forage: [.45], fishing: [] };
  function task() {
    const t = P.task; if (!t) { taskT = null; return; } if (!taskT || taskT.t !== t) taskT = { t, i: 0, next: t.t0 + .3 }; const q = (GT - t.t0) / Math.max(.1, t.t1 - t.t0); if (q < 0 || P.ghost) return;
    const n = t.node, step = (parts, fn) => { while (taskT.i < parts.length && q >= parts[taskT.i]) { taskT.i++; fn(); } }, h = headingOf(P);
    if (n && t.kind === 'gather') {
      const x = n.x + .5, y = n.y + .5, f = P.x - P.y > x - y;
      if (n.skill === 'fishing') { cast = n; if (GT > taskT.next + .9) { taskT.next = GT; beat('float', x, y); } return; }
      step(PART[n.skill] || [], () => strokeAt(n, f));
    } else if (t.kind === 'survey' && n) step([.5], () => play('w_dust', n.x + .5, n.y + .5, { sc: .8, d: n.x + n.y + 2.2 }));
    else if (t.kind === 'dig' || t.label === 'Digging') step([.2, .5, .8], () => beat('dig', P.x + h[0] * .7, P.y + h[1] * .7, rn() < .5));
    else if (t.kind === 'skin' || t.kind === 'owcarve') step([.5], () => { const c = t.corpse || P.lootOpen || P.sel; if (c && c.kind === 'corpse') beat('carve', c.x, c.y, rn() < .5, c); });
    else if (t.kind === 'owkindling' || t.kind === 'kindling') step([.3, .7], () => beat('chop', P.x + h[0] * .7, P.y + h[1] * .7));
    else if (/^(lock|owlock|owpick|disarm)$/.test(t.kind)) step([.35, .75], () => play('w_sparks', P.x + h[0] * .6, P.y + h[1] * .6, { z: 14, sc: .7 }));
    else if ((t.kind === 'craft' || t.kind === 'repair') && GT >= taskT.next && t.t1 - GT > .2) { taskT.next = GT + .55 * (1 + (taskT.n = (taskT.n || 0) + 1) % 2 * .1); const k = t.kind === 'repair' ? (benchOf(P, 'smith').hands ? 'saw' : 'smith') : kindOf(SF.RECIPE[t.r]); if ((k !== 'cook' && k !== 'brew' && k !== 'smelt') || taskT.n % 2) craftBeat(P, k); if (k === 'smith') { t.beat = GT; t.beatNext = taskT.next; const b = benchOf(P, k); if (!b.hands) { faceToward(P, b.x, b.y); if (t.online) owTurn(); } } }
  }
  const strokeAt = (n, f) => { const x = n.x + .5, y = n.y + .5, wood = n.skill === 'lumberjacking', q = n.skill === 'forage' ? 0 : .3, l = Math.hypot(P.x - x, P.y - y) || 1; beat(wood ? 'chop' : n.skill === 'forage' ? 'pick' : 'mine', x + (P.x - x) / l * q, y + (P.y - y) / l * q, f); };

  /* ----- told by the sounds ----- */
  const doorAt = o => { const d = o && o.key && DOORS.find(d => 'door' + d.key === o.key); return d ? doorMid(d) : null; };
  const nodePt = at => { if (at && at.kind === 'npc') { const g = at.life && at.life.goal; return g && g.nx !== undefined ? [g.nx + .5, g.ny + .5, at] : nearNode(at); } return [at.x, at.y, at === P ? null : P]; };
  function nearNode(e, water) {   // the face, the tree or the water beside a townsperson at work
    let b = null, bd = water ? 5 : 2.6; const R = water ? 4 : 2, X = Math.floor(e.x), Y = Math.floor(e.y);
    for (let y = Y - R; y <= Y + R; y++) for (let x = X - R; x <= X + R; x++) { const t = tAt(x, y); if (water ? t !== T.WA : !(t === T.TR || (nodeAt(x, y) || {}).skill === 'mining')) continue; const d = Math.hypot(x + .5 - e.x, y + .5 - e.y); if (d < bd) { bd = d; b = [x + .5, y + .5, e]; } } return b;
  }
  const stroke = (kind, at) => { const n = nodePt(at); if (!n) return; const w = n[2] || P, l = Math.hypot(w.x - n[0], w.y - n[1]) || 1; beat(kind, n[0] + (w.x - n[0]) / l * .3, n[1] + (w.y - n[1]) / l * .3, w.x - w.y > n[0] - n[1]); };
  const EV = {
    'gather.mine': at => { const t = tAt(Math.floor(at.x), Math.floor(at.y)); if (at.kind !== 'npc' && t === T.CH) { for (let i = 0; i < 3; i++) play('w_earth', at.x + (i - 1) * .4, at.y + (i % 2) * .4, { sc: 1.6, delay: i * .08, flip: i === 1 }); play('w_gleam', at.x, at.y, { delay: .5, pri: 1 }); } else if (at.kind !== 'npc' && (t === T.WA || t === T.SH)) play('w_splash', at.x, at.y, { sc: 2 }); else stroke('mine', at); },
    'gather.chop': at => stroke('chop', at), 'gather.forage': at => beat('pick', at.x, at.y),
    'skin.cut': at => { beat('carve', at.x, at.y, false, at.kind === 'corpse' ? at : null); beat('carve', at.x, at.y, true, at.kind === 'corpse' ? at : null); },
    'fish.cast': () => { const n = P.task && P.task.node; if (n) { cast = n; play('w_splash', n.x + .5, n.y + .5, { sc: .6, delay: .35 }); if (taskT) taskT.next = GT + .6; } },
    'fish.catch': () => { const n = cast; if (n) play('w_splash', n.x + .5, n.y + .5, { sc: 1.3 }); },
    'craft.fail': at => { const p = benchOf(at, 'smith'); play('w_soot', p.x, p.y, { z: 18, d: p.x + p.y + 1.5, sc: .8 }); },
    'door.unlock': at => play('w_glint', at.x, at.y, { z: 10, sc: 1.3 }),
    'chest.open': at => { play('w_dust', at.x, at.y, { z: 4, d: at.x + at.y + 1 }); play('w_glint', at.x, at.y, { z: 10, sc: 1.6, delay: .15, d: at.x + at.y + 1 }); },
    'world.hearth': at => play('w_embers', at.x, at.y, { sc: 1.3, d: at.x + at.y + 1 }), 'world.beacon': at => { play('w_embers', at.x, at.y, { sc: 2, z: 60, d: at.x + at.y + 1.5 }); },
    'quest.complete': () => gleam(P),
  };
  for (const [k, v] of Object.entries({ smith: 'smith', smelt: 'smelt', saw: 'saw', fletch: 'saw', tinker: 'fine', alchemy: 'brew', cook: 'cook', stitch: 'sew' })) EV['craft.' + k] = at => craftBeat(at, v);
  function heard(ev, at, o) {
    try {
      if (!P || !ev) return; at = at || P; if (!near(at.x, at.y)) return; const f = EV[ev]; if (f) return void f(at, o);
      if (/^door\..*(open|close)$/.test(ev)) { const m = doorAt(o); if (m) play('w_dust', m[0], m[1], { sc: .8, d: m[0] + m[1] + 1 }); }
    } catch (e) { }
  }

  /* ----- direct calls ----- */
  const gleam = at => play('w_gleam', at.x, at.y, { pri: less() ? 0 : 2, d: at.x + at.y + .4 });
  /* a trap goes off: 'teeth' (a snare or a snapping box), 'gas' (a poison needle), 'fire' (a bursting chest) */
  function trap(kind, x, y) {
    if (kind === 'fire') { play('w_gush', x, y, { sc: 1.3, pri: 3, d: x + y + 1.5 }); play('w_soot', x, y, { sc: 1.6, z: 20, delay: .45, d: x + y + 1.4 }); }
    else if (kind === 'gas') play('w_gas', x, y, { sc: 1.3, pri: 3, d: x + y + 1.5 }); else play('w_teeth', x, y, { pri: 3, d: x + y + .5 });
  }
  /* a house goes up: dust along its walls. rs: [[x0, y0, x1, y1], ...] */
  function built(rs) { for (const [x0, y0, x1, y1] of rs || []) for (let i = 0, n = 9; i < n; i++) { const q = (i + .5) / n, w = x1 - x0, h = y1 - y0, s = q * (w + h), x = s < w ? x0 + s : x1, y = s < w ? y1 : y1 - (s - w); play('w_dust', x + .2, y + .2, { sc: 2, delay: rn() * .35, d: x + y + 1 }); } }
  /* a camp is broken: its fire goes out, dust where its tents stood */
  function camp(c, ps) { if (!c || !Number.isFinite(c.x)) return; play('w_soot', c.x, c.y, { sc: 1.6, pri: 1 }); (ps || [[c.x - 2, c.y], [c.x, c.y - 2], [c.x + 2, c.y + 1]]).slice(0, 6).forEach(([x, y], i) => play('w_dust', x, y, { sc: 2, delay: .1 + i * .12 })); }
  /* the banner war: a standard comes home or changes hands: a shaft of light in the side's colour over its pedestal */
  function standards(was, now) {
    if (!Array.isArray(was) || typeof BW === 'undefined') return;
    for (const s of now || []) { const o = was.find(q => q && q.town === s.town); if (!o || (o.holder === s.holder && o.state === s.state)) continue; const side = s.holder || o.holder, p = BW.pedestals.find(q => q.town === s.town); if (p && side) play(side === 'pact' ? 'w_pact' : 'w_oath', p.x, p.y, { pri: 2, sc: 1.5, d: p.x + p.y + 1 }); }
  }

  /* ----- townsfolk at work: a stroke every few seconds each, only near you and under no other roof ----- */
  const ROLE = { smith: 'smith', forgemistress: 'smith', workshop: 'saw', fletcher: 'saw', carpenter: 'saw', tailor: 'sew', weaver: 'sew', tinker: 'fine', apothecary: 'brew', reagents: 'brew', alchemist: 'brew', innkeeper: 'cook', cook: 'cook', baker: 'cook' };
  function folk() {
    if (GT < workT) return; workT = GT + .25; if (quiet()) return;
    for (const e of ents) {
      if (e.kind !== 'npc' || e.gone || e.ghost || e.downed || e.npcDead || e.hidden || !near(e.x, e.y, 14)) continue; const l = e.life, doing = l && l.doing; if (e._wfT > GT) continue;
      let k = null; if (doing === 'gather') k = l.prof === 'fisher' ? 'fish' : e.online ? 'node' : null; else if (!doing || doing === 'work' || doing === 'idle') k = ROLE[e.role] || (l && ROLE[l.prof]) || null; const still = Math.abs(e.x - e._wfX) + Math.abs(e.y - e._wfY) < .02; e._wfX = e.x; e._wfY = e.y; if (!k || !still || !seen(e.x, e.y)) continue;
      const first = !e._wfT; e._wfT = GT + (k === 'node' ? 6 : 3.2 + hs(e.id | 0, Math.floor(GT)) * 3.4); if (first) { e._wfT = GT + hs(e.id | 0, 5) * 4; continue; }
      if (k === 'fish') { const n = nearNode(e, true); if (n) play(rn() < .3 ? 'w_splash' : 'w_ripple', n[0], n[1], { sc: .8, d: n[0] + n[1] - .5 }); }
      else if (k === 'node') { const n = nearNode(e); if (n) stroke(l.prof === 'woodcutter' ? 'chop' : 'mine', e); }
      else { if (STN[k] && benchOf(e, k).hands && k !== 'fine') continue; craftBeat(e, k); if (k === 'smith') { const p = benchOf(e, k); play('w_sparks', p.x, p.y, { z: 20, sc: 1.3, delay: .7, d: p.x + p.y + 1.5, flip: rn() < .5 }); } }
    }
  }

  /* ----- other players at work (online) -----
     The server says when somebody's work begins or ends (combat 'toil', the enter payload's wk), not each stroke: the page keeps the
     time itself, with the rhythm of your own work. e.toil: { w, x, y } at a node, { w } at a bench. */
  const GATHERS = { mining: 1, lumberjacking: 1, forage: 1, fishing: 1 };
  function toil(r) {   // the server's row, checked
    if (!Array.isArray(r) || typeof r[0] !== 'string') return null; const w = r[0];
    if (Object.hasOwn(GATHERS, w)) return Number.isFinite(r[1]) && Number.isFinite(r[2]) ? { w, x: r[1], y: r[2] } : null;
    return w === 'repair' || w === 'smelt' || Object.hasOwn(SKILL, w) ? { w } : null;
  }
  function others() {
    if (GT < toilT) return; toilT = GT + .03; if (quiet()) return; let n = 0;
    for (const e of ents) {
      const t = e.toil; if (!t || e.kind !== 'remote' || e.gone || !near(e.x, e.y, 14)) continue;
      const k = toilAt(e); if (!k) { t.b = undefined; continue; }   // src/npc3d.js: the clock the swing is drawn by
      const q = GT - k.t0, d = k.t1 - k.t0; let b;   // which beat of the work this is: one drawn at each new beat
      if (t.x === undefined) b = q < .3 ? -1 : Math.floor((q - .3) / 1.155) * 2 + ((q - .3) % 1.155 >= .605 ? 1 : 0);
      else if (t.w === 'fishing') b = k.i * 3 + Math.min(2, Math.floor((q + .55) / .9));
      else b = k.i * 2 + (PART[t.w] || []).filter(p => q >= p * d).length - 1;
      if (b === t.b) continue; const first = t.b === undefined; t.b = b; if (first || b < 0 || !seen(e.x, e.y) || ++n > 6) continue;   // a crowd of smiths takes turns
      if (t.x !== undefined) {
        const x = t.x + .5, y = t.y + .5, l = Math.hypot(e.x - x, e.y - y) || 1, r = t.w === 'forage' ? 0 : .3, f = e.x - e.y > x - y;
        if (t.w === 'fishing') { if (b % 3 === 1) play('w_splash', x, y, { sc: .6 }); else beat('float', x, y); }
        else beat(t.w === 'mining' ? 'mine' : t.w === 'forage' ? 'pick' : 'chop', x + (e.x - x) / l * r, y + (e.y - y) / l * r, f);
      } else { const c = t.w === 'repair' ? (benchOf(e, 'smith').hands ? 'saw' : 'smith') : t.w === 'smelt' ? 'smelt' : SKILL[t.w]; if ((c !== 'cook' && c !== 'brew' && c !== 'smelt') || b % 2) craftBeat(e, c); }
    }
  }

  /* ----- the ground round you, looked over once a second: shores, trees, fountains ----- */
  const wet = t => t === T.WA || t === T.SH, land = (x, y) => { const t = tAt(x, y); return !wet(t) && t !== T.BR && t !== T.RK; }, EX = [.5, .64, .5, .34], EY = [.64, .5, .34, .5];   // the painted bank reaches over the water's edge
  function survey() {
    if (GT - sv.t < 1 && Math.hypot(P.x - sv.x, P.y - sv.y) < 3) return; sv.t = GT; sv.x = P.x; sv.y = P.y; sv.shore.length = sv.trees.length = sv.fount.length = 0; const X = Math.floor(P.x), Y = Math.floor(P.y), R = 17;
    for (let y = Y - R; y <= Y + R; y++) for (let x = X - R; x <= X + R; x++) {
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const t = tAt(x, y);
      if (t === T.TR) sv.trees.push(x, y); else if (wet(t)) { const a = [land(x, y - 1), land(x - 1, y), land(x, y + 1), land(x + 1, y)]; if (!(a[0] || a[2]) !== !(a[1] || a[3]) && hs(x, y, 1) < .85) for (let s = 0; s < 4; s++) if (a[s]) sv.shore.push(x, y, s); }   // a straight edge only: at a corner two lines would cross
      const pc = PIECES.get(y * W + x); if (pc) for (const p of pc) if (p.id === 'td_fountain') sv.fount.push(p); else if (/^(td_tree_(small|small_b|blossom)|tree_autumn_birch)$/.test(p.id)) sv.trees.push(x, y);
    }
  }
  function ground(g, vis, v) {   // drawn on the ground itself, under everybody
    const on = (X, Y) => X > v.x - 40 && X < v.x + v.w + 40 && Y > v.y - 40 && Y < v.y + v.h + 60, wx = typeof wxHere === 'function' && wxMode() !== 'off' ? wxHere() : null, rain = wx && wx.i > .2 && (wx.kind === 'rain' || wx.kind === 'storm');
    if (VFX.pxHas('w_shore')) for (let i = 0, n = 0; i < sv.shore.length; i += 3) { const x = sv.shore[i], y = sv.shore[i + 1], s = sv.shore[i + 2], X = SX(x + EX[s], y + EY[s]), Y = SY(x + EX[s], y + EY[s]); if (on(X, Y) && n++ < 90) draw(g, 'w_shore', X, Y, 1, s % 2 > 0, GT + hs(x >> 2, y >> 2) * 3 + (x + y) * .12); }
    for (const p of sv.fount) { const X = SX(p.x, p.y), Y = SY(p.x, p.y) - (p.h || 0); if (on(X, Y - 40)) vis.push({ d: (p.d === undefined ? p.x + p.y : p.d) + .01, p: { draw: () => VFX.pxLoop(g, 'w_fountain', X, Y, 1, p.x * 3) } }); }
    if (rain && !insideBuild(P.x, P.y) && VFX.pxHas('w_drop')) {   // rain on the ground: little crowns, and rings on water and in the wet of the road
      const n = Math.round((wxMode() === 'light' ? 12 : 44) * wx.i * Math.min(2, v.w * v.h / 230400)), per = .9;
      for (let i = 0; i < n; i++) { const q = GT / per + i / n, c = Math.floor(q), a = (q - c) * per, X0 = v.x + hs(i, c, 3) * v.w, Y0 = v.y + hs(i, c, 4) * v.h, x = (X0 / HW + Y0 / HH) / 2, y = (Y0 / HH - X0 / HW) / 2, t = tAt(Math.floor(x), Math.floor(y)); if (insideBuildTile(Math.floor(x), Math.floor(y)) || TALL[t]) continue;
        if (wet(t) || (t === T.RD && i % 3 === 0)) { if (VFX.pxHas('w_ripple')) draw(g, 'w_ripple', X0, Y0, wet(t) ? .7 : .5, false, Math.min(a, .85)); } else if (a < .33) draw(g, 'w_drop', X0, Y0, 1, i % 2 > 0, a); }
    }
    if (!rain && !(wx && wx.kind === 'snow') && VFX.pxHas('w_leaf') && VFX.pxHas('w_leaf2')) for (let i = 0, n = 0; i < sv.trees.length && n < 14; i += 2) {   // a leaf comes down from a tree now and then
      const x = sv.trees[i], y = sv.trees[i + 1], per = 11 + hs(x, y, 7) * 14, q = GT / per + hs(x, y, 8), c = Math.floor(q), a = (q - c) * per, D = 4.2; if (a > D) continue;
      const k = a / D, w = (hs(x, y, c) - .5) * 44, X = SX(x + .5, y + .5) + w + Math.sin(a * 2.1 + c) * 9 + k * 14, Y = SY(x + .5, y + .5) - 84 * (1 - k) + 6; if (!on(X, Y)) continue; n++;
      vis.push({ d: x + y + 2.6, p: { draw: () => VFX.pxLoop(g, hs(x, c, 9) < .4 ? 'w_leaf' : 'w_leaf2', X, Y, 1.6, c * 3) } });
    }
    if (wx && wx.kind === 'storm' && !wx.forced && wxMode() === 'full') {   // the lightning that lights the sky strikes somewhere at the edge of sight
      const age = SF_WEATHER.lightning(wxNowMs(), P.x, P.y); if (age >= 0 && age < 220) { const at_ = Math.round((wxNowMs() - age) / 50); if (Math.abs(at_ - strike) > 2) { strike = at_; const a = (hs(at_, 5) - .5) * 2.2 + Math.PI * 1.25, r = 9 + hs(at_, 6) * 3; VFX.px('bolt', P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, { sc: 1, pri: 0, lt: 'bolt', flip: hs(at_, 7) < .5 }); } }
    }
  }
  function ships() {   // spray at the bow of a ship under way
    if (typeof SHIPV === 'undefined' || !SHIPV.list) return;
    for (const s of SHIPV.list) { const o = s._wf || (s._wf = { x: s.x, y: s.y, t: GT, next: 0 }), dt = GT - o.t; if (dt < .25) continue; const v = Math.hypot(s.x - o.x, s.y - o.y) / dt, dx = s.x - o.x, dy = s.y - o.y; o.x = s.x; o.y = s.y; o.t = GT;
      if (v < .4 || v > 30 || !near(s.x, s.y, 22) || GT < o.next) continue; o.next = GT + .38; const h = SHX.kind(s.kind).L / 2 + .8, l = Math.hypot(dx, dy) || 1, x = s.x + dx / l * h, y = s.y + dy / l * h; for (const q of [-.8, .8]) play('w_splash', x - dy / l * q, y + dx / l * q, { z: -36, sc: 1.2, flip: q > 0, d: x + y - 1, delay: q > 0 ? .1 : 0 }); play('w_ripple', s.x - dx / l * h, s.y - dy / l * h, { z: -30, sc: 1.8, d: s.x + s.y - h - 2 }); }   // the painted waterline lies below the deck's own height; rings spread in her wake
  }
  function things() {   // wreckage still smoking, a rare thing on the ground catching the light
    if (GT < rareT) return; rareT = GT + 2.6;
    if (typeof ROADS !== 'undefined') for (const c of ROADS.by.values()) if (near(c.x, c.y) && c.pieces[0] && !c.pieces[0][1].faint) play('w_soot', c.x, c.y, { sc: 1.2, z: 8, d: c.x + c.y + 1 });
    let n = 0; for (const e of ents) if (e.kind === 'corpse' && e.pile && n < 3 && near(e.x, e.y, 12)) { const one = groundOne(e); if (one && SF.RARES && SF.RARES.is(one)) { n++; play('w_glint', e.x, e.y, { z: 6, sc: 1.4 }); } }
  }
  function moved() {   // stairs: dust where you step out; a public moongate: its light on you
    if (stairAt === undefined) stairAt = P.stairT; if (P.stairT !== stairAt) { stairAt = P.stairT; play('w_dust', P.x, P.y, { sc: 1.3, delay: .15 }); }
    if (P0 && P0.p === P && Math.hypot(P.x - P0.x, P.y - P0.y) > 12 && ANN.gates.some(q => Math.hypot(q.x - P.x, q.y - P.y) < 5)) play('w_gate', P.x, P.y, { pri: 2, delay: .1 }); P0 = { p: P, x: P.x, y: P.y };
  }

  let warm = ['w_teeth', 'w_dust', 'w_glint'];   // small sheets that must be there the first time (the bigger ones wait a moment)
  function frame(g, vis, v) {
    if (!P) return; try {
      if (warm.length && GT > 4 && VFX.pxHas(warm[0])) warm.shift();
      moved(); task(); folk(); others(); ships(); things(); if (!v.dun && !v.st && !quiet()) { survey(); ground(g, vis, v); }
      for (let i = L.length - 1; i >= 0; i--) { const e = L[i], s = due(e); if (s < 0) { L.splice(i, 1); continue; } if (!s) continue;
        if (e.d < e.x + e.y - .4 && !v.st) drawOne(g, e); else vis.push({ d: v.st ? 1e9 : e.d, p: { draw: () => { if (v.st) g.setTransform(1, 0, 0, 1, -CAM.x, -CAM.y); drawOne(g, e); if (v.st) g.setTransform(1, 0, 0, 1, -v.x, -v.y); } } }); }   // upstairs: in the storey's own frame
    } catch (e) { WFX.err = String(e && e.stack || e); }
  }
  function after(g) {   // over the night
    if (!P || quiet() || VIEW || levelAt(Math.floor(P.x), Math.floor(P.y))) return; try {
      const h = hourOfDay(), feast = typeof hwOn === 'function' && hwOn(), night = h > 20.5 || h < 4, wx = typeof wxHere === 'function' ? wxHere() : null, dry = !wx || wx.i < .2 || wx.kind === 'clear' || wx.kind === 'cloud', vw = LB.width, vh = LB.height, out = !insideBuild(P.x, P.y); if (!out) return;
      g.save(); g.setTransform(1, 0, 0, 1, -CAM.x, -CAM.y);
      if (night && dry && !feast && VFX.pxHas('w_glint')) for (let i = 0; i < 12; i++) {   // fireflies over grass
        const per = 7 + i % 4, q = GT / per + i * .37, c = Math.floor(q), a = q - c, bx = Math.floor(P.x + (hs(i, c, 11) - .5) * 20), by = Math.floor(P.y + (hs(i, c, 12) - .5) * 20); if (tAt(bx, by) !== T.G || insideBuildTile(bx, by)) continue;
        const X = SX(bx, by) + Math.sin(a * 9 + i) * 18 + a * 20, Y = SY(bx, by) - 14 - Math.sin(a * 6 + c) * 9, on = Math.max(0, Math.sin(a * Math.PI)) * Math.max(0, Math.sin(GT * 2.2 + i * 1.7)); if (on < .08) continue;
        g.globalAlpha = on * .16; g.fillStyle = '#c8d860'; g.fillRect(Math.round(X) - 3, Math.round(Y) - 2, 7, 5); g.fillRect(Math.round(X) - 2, Math.round(Y) - 3, 5, 7); g.globalAlpha = on; g.fillStyle = '#e8f08a'; g.fillRect(Math.round(X), Math.round(Y), 1, 1); g.globalAlpha = on * .6; g.fillRect(Math.round(X), Math.round(Y) + 1, 1, 1); }
      if (feast && (h > 18.5 || h < 1) && dry) for (const sh of SHRINES) {   // Hearthwake: rockets over the towns, the same for everybody there
        if (sh.id === 'camp' || Math.hypot(sh.x - P.x, sh.y - P.y) > 40) continue; const now = (typeof wxNowMs === 'function' ? wxNowMs() : Date.now()) / 1000, per = 5.5;
        for (const j of [0, 1, 2]) { const q = now / per + j * .37, c = Math.floor(q) % 1e6, a = (q - Math.floor(q)) * per; if (a > 2.5 || hs(c, j, sh.x | 0) > .6) continue; const k = hs(c, j, 21) < .6 ? 'w_rocket' : 'w_rocket2'; if (!VFX.pxHas(k)) continue; const X = SX(sh.x, sh.y) + (hs(c, j, 22) - .5) * 460, Y = SY(sh.x, sh.y) - 40 + (hs(c, j, 23) - .5) * 110, b = (a - .6) / .7;
          if (b > 0 && b < 1) { g.save(); g.globalCompositeOperation = 'lighter'; const l = g.createRadialGradient(X, Y - 60, 4, X, Y - 60, 190); l.addColorStop(0, k === 'w_rocket' ? `rgba(240,190,90,${.4 * (1 - b)})` : `rgba(230,80,60,${.4 * (1 - b)})`); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(X - 190, Y - 250, 380, 380); g.restore(); }   // its light on the roofs and the snow
          draw(g, k, X, Y, 1, hs(c, j, 24) < .5, a); } }
      g.restore(); g.globalAlpha = 1;
    } catch (e) { WFX.err = String(e && e.stack || e); }
  }
  return { heard, toil, beat, play, trap, built, camp, gleam, standards, frame, after, kindOf, get count() { return L.length; }, get list() { return L; }, err: '' };
})();
