/* ================= NPCs ON THE 3D SPRITES (v0.88) =================
   Townsfolk, guards, NPC adventurers, the hireling and human enemies are drawn from the same Blender-rendered sheets as the
   player (src/hero3d-art.js, HERO3D; drawPlayer3D in src/game.js), dressed by the wardrobe (src/wardrobe.js, SF.WARDROBE),
   which follows docs/art/NPC_LOOK_ASSIGNMENTS.md and the costume matrix. Cosmetic only: nothing here is an item anyone owns.

   What an NPC looks like (n3Look):
     · body: the wardrobe identity (male or female, stable per actor id);
     · outfit sheet from the chest piece, exactly like the player: plate → plate, chain or ringmail → chain, leather, studded
       or bone or dragon → leather (their own art is per piece, player only); otherwise the work clothes (shirt and apron) for apron trades and labourers, else the common clothes;
     · colour: the common and work clothes take the wardrobe palette (shirt, or robe, colour on the cloth between shoulders
       and hem; trouser colour on the dark cloth below it) through a luminance-keeping recolour, so a crowd varies without new art; armour keeps its rendered look;
     · held: the wardrobe weapon (guards, bandits) or the working prop when it is one of the rendered tools (pickaxe, hatchet,
       knife), drawn as the second sheet like the player's weapon;
     · helmet and shield: overlay sheets (HERO3D.helmets / HERO3D.shields, rendered with the body as holdout) for the helmet
       and shield ids that have a model; a shield beside a two-handed weapon draws nothing. Under a helmet the outfit sheet is
       its helmed variant (outfit_<set>_helmed: hair off, face kept, tools/art-pipeline/blender/strip_hair.py) where one exists.
   Draw order: outfit, shield, weapon, helmet. A sheet that is not rendered yet simply draws nothing.
   Not rendered yet (the wardrobe still records them): cloth and leather caps, coifs, cloaks, tabards and heraldry, robes
   (drawn as recoloured common clothes), aprons on non-work outfits, and the props without a model.

   Pose comes from the simulation (walking, running, war stance, lunges, mob strikes, hits, knocked down); timings stay the
   simulation's. Recoloured strips (one canvas per look × clip × direction) are built a few per frame and kept in a bounded
   cache; until a strip is ready the uncoloured sheet is drawn, and until a sheet is loaded the previous sprite is drawn.
   Off with ?npc3d=0, and whenever the 3D player is off (?hero3d=0, or the page opened from disk). */
const N3 = { strips: new Map(), px: 0, MAXPX: 2e6, frame: -1, built: 0, PER_FRAME: 2,
  off: (() => { try { return new URLSearchParams(location.search).get('npc3d') === '0'; } catch (_) { return false; } })() };
// roles whose look-assignment base family is the work clothes (docs/art/NPC_LOOK_ASSIGNMENTS.md §2), besides the apron trades
const N3_WORK = new Set(['blacksmith', 'farmer', 'fisher', 'fishmonger', 'sailor', 'miner', 'woodcutter', 'tanner']);
const N3_PROP = { pickaxe: 'pickaxe', hatchet: 'hatchet', knife: 'knife' };   // wardrobe props that are rendered game tools → HERO3D.weapons key
function n3OutfitOf(chestId, work) {
  const ch = chestId || '';
  if (/^plate/.test(ch)) return 'plate'; if (/^(chain|ringmail)/.test(ch)) return 'chain'; if (/^(leather|studded|bone|dragon)/.test(ch)) return 'leather';
  return work ? 'work' : 'common';
}
const n3HelmJob = id => { const m = id && typeof HERO3D !== 'undefined' && HERO3D.helmets && HERO3D.helmets[id]; return m ? 'helm_' + m : null; };
const n3NeckJob = id => { const m = id && typeof HERO3D !== 'undefined' && HERO3D.necks && HERO3D.necks[id]; return m ? 'neck_' + m : null; };   // gorgets (gear pieces)
const n3BeltJob = id => { const m = id && typeof HERO3D !== 'undefined' && HERO3D.belts && HERO3D.belts[id]; return m ? 'belt_' + m : null; };
const n3ShieldJob = id => { const m = id && typeof HERO3D !== 'undefined' && HERO3D.shields && HERO3D.shields[id]; return m ? 'shield_' + m : null; };
function n3WeaponJob(id) {
  if (!id) return null; const m = HERO3D.weapons[id]; if (m) return 'weapon_' + m[0];
  const d = SF.WEAPONS && SF.WEAPONS[id], fam = d && d.fam; if (!fam) return null;   // an unlisted weapon: its family's look (a staff has none)
  const alt = Object.keys(HERO3D.weapons).find(k => HERO3D.weapons[k][1] === fam); return alt ? 'weapon_' + HERO3D.weapons[alt][0] : null;
}
const n3Hex = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h) ? h.toLowerCase() : null;
/* the look of an actor, re-checked twice a second (activity changes slowly); null → not a human this renderer draws */
function n3Look(e) {
  if (e._n3 !== undefined && GT - (e._n3T || 0) < .5) return e._n3; e._n3T = GT;
  let L = null;
  if ((e.kind === 'ally' || e.kind === 'remote' || e.adv || e.advOn) && e.equip) {   // real equipment: exactly what they wear (the hireling, NPC adventurers; MP-04-04d: online too)
    const id = e.actorId || e.aid || e.name || 'ally', body = e.kind === 'ally' ? 'female' : e.kind === 'remote' ? (e.look && e.look.body === 'female' ? 'female' : 'male') : (SF.WARDROBE ? SF.WARDROBE.identityFor(id, {}).body : 'male');
    const q = e.equip, w = q.weapon, wid = w && ((SF.ITEMS[w.id] && SF.ITEMS[w.id].wpn) || w.id);
    const two = !!(SF.WEAPONS[wid] && SF.WEAPONS[wid].two);
    const outfit = n3OutfitOf(q.chest && q.chest.id, !!q.tunic), cloth = outfit === 'common' || outfit === 'work', clothHex = e.kind === 'remote' && cloth && SF.GEAR && SF.GEAR.clothHex ? n3Hex(SF.GEAR.clothHex(e.look)) : null;   // another player: the colour their creator chose for the shirt
    L = { body, outfit, wj: n3WeaponJob(wid), fam: (SF.WEAPONS[wid] || {}).fam || null, shirt: clothHex, trous: null,
      hj: n3HelmJob(q.head && q.head.id), nj: n3NeckJob(q.neck && q.neck.id), bj: n3BeltJob(q.belt && q.belt.id), sj: two ? null : n3ShieldJob(q.shield && q.shield.id), mat: { head: q.head, neck: q.neck, belt: q.belt, shield: q.shield, weapon: w } };
  } else if (SF.WARDROBE && e.actorId && (e.kind === 'npc' || e.kind === 'mon')) {
    const c = wdCtx(e), sig = SF.WARDROBE.outfitState(e, c);
    if (e._n3 !== undefined && e._n3Sig === sig) return e._n3; e._n3Sig = sig;
    const D = SF.WARDROBE.resolve(e, c);
    if (D) {
      const pc = D.pieces, apron = D.overlays.some(o => /^apron/.test(o.id)), work = apron || N3_WORK.has(D.role);
      const body = D.body === 'female' ? 'female' : 'male', ch = (pc.chest && pc.chest.id) || '', has = j => !!(HERO3D.have[body] && HERO3D.have[body]['outfit_' + j]);
      let outfit = n3OutfitOf(ch, work), mode = null;
      // the v1.1 outfits where their sheets exist (else the nearest of the five): robe (M08), chain + tabard (M09), leather + hooded cloak (M10)
      if (pc.robe && !ch && has('robe')) { outfit = 'robe'; mode = 'robe'; }
      else if (outfit === 'chain' && pc.tunic && pc.tunic.id === 'tabard' && has('tabard')) { outfit = 'tabard'; mode = 'light'; }
      else if (pc.cloak && (outfit === 'leather' || outfit === 'common') && !pc.robe && has('cloak')) outfit = 'cloak';
      const king = e.role === 'king' && has('royal'); if (king) { outfit = 'royal'; mode = null; }   // Lord Scottish's own armour (AB_ROYAL), worn by nobody else
      const cloth = outfit === 'common' || outfit === 'work';
      const top = pc.robe || pc.shirt, wid = D.weapon ? D.weapon.id : (D.prop && N3_PROP[D.prop]) || null;
      L = { body, outfit, mode, wj: n3WeaponJob(wid), fam: (SF.WEAPONS[wid] || {}).fam || null,
        shirt: cloth || mode === 'robe' ? n3Hex(top && top.dye) : mode === 'light' ? n3Hex(pc.tunic.dye) : null, trous: cloth && outfit === 'common' ? n3Hex(pc.trousers && pc.trousers.dye) : null, role: D.role, rank: D.rank || null,
        hj: n3HelmJob(pc.head && pc.head.id), nj: n3NeckJob(pc.neck && pc.neck.id), bj: n3BeltJob(pc.belt && pc.belt.id), sj: D.shield && !(SF.WEAPONS[wid] && SF.WEAPONS[wid].two) ? n3ShieldJob(D.shield.id) : null,
        mat: { head: pc.head, neck: pc.neck, belt: pc.belt, shield: D.shield, weapon: D.weapon && { id: D.weapon.item || D.weapon.id, material: D.weapon.material } } };   // wardrobe materials tint the overlays
      if (king) L.hj = L.nj = L.bj = L.sj = null;   // the crown, collar and cape are part of the sheet
    }
  }
  if (L) { if (!HERO3D.have[L.body]) L.body = 'male'; L.job = 'outfit_' + L.outfit;
    if (L.hj && HERO3D.have[L.body]['outfit_' + L.outfit + '_helmed']) { L.job0 = L.job; L.job += '_helmed'; }   // under a helmet: the same outfit with the hair taken off (face kept), so no hair shows round the helmet
    L.key = L.body + '/' + L.job + '/' + (L.shirt || '') + (L.trous || '') + (L.mode || ''); }
  return e._n3 = L;
}
/* the simulation's state → the 3D clip and frame (visual only) */
/* another player at work (online): e.toil { w, x, y } is what the server said (combat 'toil', the enter payload's wk); no strokes come,
   so the page keeps the time, in the rhythm of your own work. The swing here and the chips in src/worldfx.js both read this clock.
   Walking stops it at once, a little ahead of the server's word. { kind (h3WorkAt's, or null), t0, t1, i } of the stroke now, or null */
const TOIL_MOVE = { mining: 'mine', lumberjacking: 'chop', fishing: 'fish', blacksmithy: 'anvil' };
function toilAt(e) {
  const t = e.toil; if (!t || e.ghost || e.downed) return null;
  if (e.speed > .3) { t.t0 = GT + .7; return null; }
  if (t.t0 === undefined) t.t0 = GT + .1; if (GT < t.t0) return null;
  if (t.turned !== t.t0) {   // face the work
    t.turned = t.t0; const s = t.w === 'blacksmithy' && STATIONS.find(s => s.k === 'anvil' && Math.hypot(s.x + .5 - e.x, s.y + .5 - e.y) < 3);
    if (s) faceToward(e, s.x + .5, s.y + .5); else if (t.x !== undefined) faceToward(e, t.x + .5, t.y + .5);
    if (e.buf) e.turn = [e.sect, e.buf[e.buf.length - 1][3]];   // the server does not know of the turn: src/online.js owInterp keeps it
  }
  const kind = TOIL_MOVE[t.w] || null, d = SF.GATHER_TIME[t.w]; if (!d || t.x === undefined) return { kind, t0: t.t0, t1: Infinity, i: 0 };
  const i = Math.floor((GT - t.t0) / (d + .15)), t0 = t.t0 + i * (d + .15); return { kind, t0, t1: t0 + d, i };   // .15: the server's pause between two strokes (gather.ts GATHER.again)
}
function n3Clip(e, L) {
  e._tool = null;
  const n = c => (HERO3D.clips[c] || { n: 1 }).n, atk = HERO3D.families[L.fam] || 'Bash1h';
  if (e._rideOn && HERO3D.clips.Ride) return e._rideOn;   // in the saddle (src/mounts.js rideSeat)
  if (e.downed) return ['Death', n('Death') - 1];
  if (e.kind === 'mon') { if (e.state === 'tele') return [atk, 2]; if (e.state === 'strike' || (e.state === 'rec' && GT - (e.st || 0) < .25)) return [atk, 5]; }
  if (e.lunge) return [atk, Math.min(n(atk) - 1, Math.floor(e.lunge * n(atk)))];
  if (e.hitT && GT - e.hitT < .3) return ['Hit', Math.min(n('Hit') - 1, Math.floor((GT - e.hitT) / .3 * n('Hit')))];
  const foe = !!(e.foe || (e.kind === 'mon' && e.target));
  const k = toilAt(e), w = k && h3WorkAt(k.kind, k.t0, k.t1); if (w) { e._tool = w[2]; return [w[0], w[1]]; }   // another player at a node or the anvil
  if (e.speed > .3) { const run = gaitRun(e), c = foe ? (run && HERO3D.clips.WarRun ? 'WarRun' : 'WarWalk') : run ? 'Run' : 'Walk'; return [c, gaitFrame(e, c)]; }   // the cycle follows the ground covered (src/game.js gaitFrame)
  gaitOf(e);   // standing: keep the gait's position current so the first step does not jump
  return foe ? ['WarIdle', h3Loop('WarIdle', e)] : ['Idle', h3Loop('Idle', e)];
}
/* the palette recolour: cloth from the shoulders to the hem (cell rows 44 to the hem, 73 male / 76 female; both bodies' figures stand on 64,106 at 72 px) →
   the shirt colour (light cloth and its neutral shadows), neutral dark cloth below the hem → the trouser colour. Skin, hair,
   leather, the outline and the apron are saturated or out of band and keep their pixels; lightness is kept, so folds stay.
   w = the strip width (a strip is one 128-px row of cells). */
const N3_TOP = 44, N3_HEM = { male: 74, female: 77 };   // the female body is 1.72 m and her shirt runs a little longer
/* modes (v1.1 outfits): 'robe' = all undyed cloth from the shoulders down takes the robe colour; 'light' = only the light linen
   (the tabard over grey mail) takes it, so the mail keeps its iron grey */
function n3Tint(a, shirt, trous, w, hem, mode, dy) {   // dy: how far this clip's feet sit from the usual row (h3Box)
  const H = hem || N3_HEM.male;
  const S = shirt && [parseInt(shirt.slice(1, 3), 16), parseInt(shirt.slice(3, 5), 16), parseInt(shirt.slice(5, 7), 16)];
  const T = trous && [parseInt(trous.slice(1, 3), 16), parseInt(trous.slice(3, 5), 16), parseInt(trous.slice(5, 7), 16)];
  const put = (i, C, k) => { for (let j = 0; j < 3; j++) { const v = k > 1 ? C[j] + (255 - C[j]) * Math.min(1, (k - 1) * .5) : C[j] * k; a[i + j] = v > 255 ? 255 : v; } };
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue; const y = w ? ((i >> 2) / w | 0) - (dy || 0) : 60;
    if (y < N3_TOP) continue;
    const r = a[i], g = a[i + 1], b = a[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = (mx - mn) / (mx + 1), l = r * .299 + g * .587 + b * .114;
    if (mode === 'cloak') {   // the hooded-cloak sheet's cape is olive brown (hue 22-55 degrees, mean luminance about 44); the clothes under it and the skin are redder, so they keep their own colours
      if (S && sat > .3 && mx > mn) { const hue = (r === mx ? ((g - b) / (mx - mn) + 6) % 6 : g === mx ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4) * 60; if (hue >= 22 && hue <= 55) put(i, S, l / (H === N3_HEM.female ? 50 : 42)); }
      continue; }
    if (l < 28) continue;
    const neutral = sat < .2 && r - b <= 10 && b - r <= 12;
    if (mode === 'robe') { if (S && sat < .3 && l >= 40) put(i, S, l / 200); continue; }
    if (mode === 'light') { if (S && sat < .25 && l >= 125) put(i, S, l / 205); continue; }
    if (y < H) { if (S && (l >= 88 ? sat < .3 : neutral)) put(i, S, l / 200); }
    else if (T && l < 88 && neutral) put(i, T, l / 50);
  }
}
function n3Strip(L, clip, dir, im) {
  const k = L.key + '/' + clip + '/' + dir; let s = N3.strips.get(k);
  if (s) { N3.strips.delete(k); N3.strips.set(k, s); return s; }   // least recently used goes first
  if (!L.force) { if (N3.frame !== NPM.frame) { N3.frame = NPM.frame; N3.built = 0; } if (N3.built >= N3.PER_FRAME) return null; N3.built++; }   // L.force: the player's own strips are never skipped
  try { const d = figPx(im, clip, dir); n3Tint(d.data, L.shirt, L.trous, d.width, N3_HEM[L.body], L.mode, h3Box(clip).y - HERO3D.anchor[1]); s = figCut(d, im, clip, dir); } catch (_) { if (_ === FIG_LATER) throw _; N3.noTint = true; return null; }
  N3.strips.set(k, s); N3.px += s.width * s.height;
  while (N3.px > N3.MAXPX && N3.strips.size > 1) { const [k0, s0] = N3.strips.entries().next().value; N3.strips.delete(k0); N3.px -= s0.width * s0.height; }
  return s;
}
/* ONE SOURCE for another character's figure (owner 12-18: "make script to match all like for player character"): { look, equip, royal }
   for an NPC, the hireling, an NPC adventurer or another player. The world draws it with the player's own piece-by-piece renderer
   (drawFigure3D → drawPlayer3D: every worn piece in its set and material, the shirt and trousers in their dyes, hair, skin, helmet,
   shield, weapon) and the paper doll (src/paperdoll.js pdCharOf) paints the very same object, so the two cannot disagree.
   NPCs without equipment wear the wardrobe's cosmetic preset (src/wardrobe.js), turned into items by wdEquip; a working prop that is
   a real tool (pickaxe, hatchet, knife) is held as one. Re-checked twice a second, like n3Look. */
function n3Figure(e) {
  if (e._fig !== undefined && GT - (e._figT || 0) < .5 && e._figTool === e._tool) return e._fig; e._figT = GT; e._figTool = e._tool;
  let F = null;
  if (e.kind === 'remote') F = { look: e.look || {}, equip: e.equip || {}, tool: e._tool || null };
  else if (e.equip && (e.kind === 'ally' || e.adv || e.advOn)) {
    const id = e.actorId || e.aid || e.name || 'ally', idt = SF.WARDROBE ? SF.WARDROBE.identityFor(id, {}) : null;
    F = { look: idt ? wdLook(Object.assign({ palette: null }, idt, { body: e.kind === 'ally' ? 'female' : idt.body })) : SF.CREATION.defaultLook(e.kind === 'ally' ? 'female' : 'male'), equip: e.equip };
  } else if (SF.WARDROBE && e.actorId && (e.kind === 'npc' || e.kind === 'mon')) {
    const c = wdCtx(e), sig = SF.WARDROBE.outfitState(e, c);
    if (e._fig !== undefined && e._figSig === sig) return e._fig; e._figSig = sig;
    const D = SF.WARDROBE.resolve(e, c);
    if (D) {
      const look = wdLook(D), equip = wdEquip(D);   // the shirt and trousers carry their dyes as items: both renderers read them there
      if (!equip.weapon && D.prop && N3_PROP[D.prop] && SF.ITEMS[D.prop]) equip.weapon = { id: D.prop, uid: 'npc' };
      F = { look, equip, royal: e.role === 'king', D };
    }
  }
  if (F) F.key = (F.tool || '') + '|' + (SF.CREATION ? SF.CREATION.lookKey(SF.CREATION.normalizeLook(F.look)) : '') + '|' + Object.keys(F.equip).sort().map(k => { const i = F.equip[k]; return i ? k + ':' + i.id + ':' + (i.material || '') + ':' + (i.dye || '') : ''; }).join(',');
  return e._fig = F;
}
/* finished figures, one strip per figure × clip × direction holding every frame of the clip (composed in one go while the piece
   tints are fresh), least recently used first out, bounded in pixels (less on touch devices); at most PER_FRAME new strips a frame.
   A crowd then costs one drawImage per person, as the whole-outfit sheets did. */
const N3F = { cv: null, sc: null, jobs: new Map(), strips: new Map(), px: 0, MAXPX: (() => { try { return matchMedia('(pointer:coarse)').matches ? 2.5e6 : 6e6; } catch (_) { return 4e6; } })(), frame: -1, built: 0, spent: 0, PER_FRAME: 2, FRAME_MS: 30, wip: null, PATIENCE: 300, waits: 0, waitF: -1 };
function n3FigureFrame(e, F, clip, fr, dir) {
  const C = HERO3D.cell[0] + 2, k = F.key + '#' + (e.downed ? 'd' : '') + clip + '#' + dir; let s = N3F.strips.get(k);
  if (s) { N3F.strips.delete(k); N3F.strips.set(k, s); }
  else {
    if (N3F.frame !== NPM.frame) { N3F.frame = NPM.frame; N3F.built = N3F.spent = 0; }
    let w = N3F.wip; if (w && w.seen < NPM.frame - 2) w = N3F.wip = null;   // the one who wanted it is gone or does something else now
    if (N3F.built >= N3F.PER_FRAME || N3F.spent > N3F.FRAME_MS || w && w.k !== k) { N3F.waits++; N3F.waitF = NPM.frame; return e._figCell && e._figKey === F.key ? e._figCell : null; }   // over this frame's budget: the last frame drawn, else (a first sight) the whole-outfit sheet for a moment
    H3.rec = N3F.jobs.get(F.key) || new Set(); N3F.jobs.set(F.key, H3.rec); if (N3F.jobs.size > 400) N3F.jobs.delete(N3F.jobs.keys().next().value);   // which sheets this figure is made of (n3Near)
    if (!w) { FIG.late = 0; h3Ahead(e.downed ? { look: F.look, equip: Object.assign({}, F.equip, { weapon: null }) } : F, clip, true); if (!FIG.late) e._figAsk = 0; else if (performance.now() - (e._figAsk || (e._figAsk = performance.now())) < N3F.PATIENCE) { H3.rec = null; N3F.waits++; N3F.waitF = NPM.frame; return e._figCell && e._figKey === F.key ? e._figCell : null; }   // a sheet is being unpacked in the background: the last frame drawn for that moment. Not there in time: opened on the spot, as always
    }
    const t0 = performance.now(), n = figFrames(clip), t = N3F.sc || (N3F.sc = document.createElement('canvas')); if (t.width < C * n) { t.width = C * n; t.height = C; w = null; } const tg = t.getContext('2d');
    if (!w) { w = N3F.wip = { k, f: 0, miss: 0, seen: 0, ext: [Infinity, Infinity, -Infinity, -Infinity] }; tg.clearRect(0, 0, t.width, C); }
    /* one strip at a time, a few of its frames in one drawn frame: a figure first seen in a new clip took a slow phone a third of a second */
    w.seen = NPM.frame; const ext = FIG.ext = w.ext;
    FIG.stop = t0 + Math.max(1, N3F.FRAME_MS - N3F.spent); FIG.done = 0;
    do { let cell; try { cell = n3FigureCell(F, clip, w.f, dir, e.downed); } catch (err) { if (err !== FIG_LATER) { FIG.stop = 0; H3.rec = FIG.ext = N3F.wip = null; throw err; } N3F.cv.width = N3F.cv.height = C; N3F.spent = Infinity; break; }   // enough recoloured for this frame
      w.miss += H3.miss; if (!cell) { FIG.stop = 0; H3.rec = FIG.ext = N3F.wip = null; return null; } tg.drawImage(cell, w.f * C, 0); w.f++; } while (w.f < n && N3F.spent + performance.now() - t0 < N3F.FRAME_MS);
    FIG.stop = 0; if (w.f < n) { N3F.spent += performance.now() - t0; H3.rec = FIG.ext = null; N3F.waits++; N3F.waitF = NPM.frame; return e._figCell && e._figKey === F.key ? e._figCell : null; }
    const miss = w.miss; N3F.built++; N3F.wip = null;
    H3.rec = FIG.ext = null; const x0 = Math.max(0, Math.floor(ext[0])), y0 = Math.max(0, Math.floor(ext[1])), cw = Math.max(1, Math.min(C, Math.ceil(ext[2])) - x0) || 1, ch = Math.max(1, Math.min(C, Math.ceil(ext[3])) - y0) || 1;   // only the part anything was drawn on is kept
    s = document.createElement('canvas'); s.width = cw * n; s.height = ch; s.cut = { c: s, oy: 0, cx: x0, cy: y0, cw, ch }; const g = s.getContext('2d'); for (let f = 0; f < n; f++) g.drawImage(t, f * C + x0, y0, cw, ch, f * cw, 0, cw, ch);
    if (!miss) { N3F.strips.set(k, s); N3F.px += s.width * s.height; while (N3F.px > N3F.MAXPX && N3F.strips.size > 1) { const [k0, s0] = N3F.strips.entries().next().value; N3F.strips.delete(k0); N3F.px -= s0.width * s0.height; } }   // a sheet still loading: drawn now, composed again later
    N3F.spent += performance.now() - t0;
  }
  e._figKey = F.key; return e._figCell = [s, Math.min(fr, figFrames(clip) - 1)];   // [strip, frame]: also what is shown while over budget
}
/* draw a figure frame through the player's renderer into a scratch cell (so the sitting crop and the ghost fade still apply) */
function n3FigureCell(F, clip, fr, dir, downed) {
  const C = HERO3D.cell[0], A = HERO3D.anchor;
  if (!N3F.cv) { N3F.cv = document.createElement('canvas'); N3F.cv.width = N3F.cv.height = C + 2; }
  const g = N3F.cv.getContext('2d'); g.clearRect(0, 0, C + 2, C + 2);
  const eq = downed && F.equip.weapon ? Object.assign({}, F.equip, { weapon: null }) : F.equip; H3.miss = 0;
  const ok = drawFigure3D(g, { look: F.look, equip: eq, tool: F.tool }, clip, fr, dir, A[0] + 1, A[1] + 1); return ok ? N3F.cv : null;
}
/* another person's ghost is the shade your own is (it was a living body a little faded); kept with the strip it was made from */
const N3_GHOST = new WeakMap();
function n3Ghost(im) {
  let c = N3_GHOST.get(im); if (c) return c; c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height); h3Shade(d.data); g.putImageData(d, 0, 0); c.cut = Object.assign({}, im.cut, { c }); N3_GHOST.set(im, c); return c;
}
/* a person near the screen keeps their sheets, or has them fetched again before they are seen (artNear in src/game.js) */
/* the sheets of someone near the screen, unpacked before they are drawn: standing, walking and what they are doing now */
function n3Soon(e, F) {
  if (!F || F.royal || N3.wholeOnly) return; const c = n3Clip(e, e._n3)[0], keep = FIG.px - FIG.own >= FIG.max; for (const k of c === 'Idle' || c === 'Walk' ? ['Idle', 'Walk'] : [c]) h3Ahead(F, k, false, keep);   // over the budget nothing new is unpacked ahead, but what is open stays open
}
function n3Near(e) {
  if (H3.off || N3.off || typeof HERO3D === 'undefined') return; if (!e._n3Pre) { if ((e.kind === 'npc' || e.kind === 'ally' || e.kind === 'remote' || (e.kind === 'mon' && MON[e.type] && MON[e.type].scout)) && n3Look(e) && e._n3.outfit !== 'royal') n3Soon(e, n3Figure(e)); return; }   // never drawn yet
  if (!e._n3) return; const L = e._n3, F = e._fig, fj = F && N3F.jobs.get(F.key), body = L.body, fb = F && F.look && F.look.body === 'female' && HERO3D.have.female ? 'female' : F ? 'male' : body, atk = HERO3D.families[L.fam] || 'Bash1h';
  const ask = (b, j) => { const have = j && HERO3D.have[b] && HERO3D.have[b][j]; if (have) for (const c of have) if (H3_CORE.includes(c) || c === atk) h3Sheet(b, j, c); };
  n3Soon(e, F); for (const j of [L.job, L.job0, L.wj, L.hj, L.sj, L.nj, L.bj]) ask(body, j); if (fj) for (const j of fj) ask(fb, j);
}
const N3_SIT = { drop: 14, top: 30, hip: 70, legs: 16 };   // sitting pose: rows of the 128-px cell (head from row 30, hips at row 70), how far the body drops, the folded leg height
/* draw a human NPC from the 3D sheets; false → the caller draws the previous sprite */
function drawNpc3D(g, e, x, y) {
  if (N3.off || H3.off || typeof HERO3D === 'undefined') return false;
  if (!(e.kind === 'npc' || e.kind === 'ally' || e.kind === 'remote' || (e.kind === 'mon' && MON[e.type] && MON[e.type].scout))) return false;
  const L = n3Look(e); if (!L) return false;
  const pre = L.key + L.wj + L.hj + L.sj + L.nj + L.bj;
  if (e._n3Pre !== pre) { e._n3Pre = pre; for (const c of ['Idle', 'Walk', 'Run', 'WarIdle', 'WarWalk', 'WarRun', 'Hit', 'Death']) for (const j of [L.job, L.wj, L.hj, L.sj, L.nj, L.bj]) if (j) h3Sheet(L.body, j, c); }
  const [clip, fr] = n3Clip(e, L), job = h3Sheet(L.body, L.job, clip) || !L.job0 ? L.job : L.job0;   // the helmed sheet still loading: the plain outfit meanwhile
  const im = h3Sheet(L.body, job, clip) || h3Sheet(L.body, job, 'Idle'); if (!im) return false;
  const useClip = im === h3Sheet(L.body, job, clip) ? clip : 'Idle', f = useClip === clip ? fr : 0;
  const hs = h3HitShift(L.body, useClip, e.sect, f); if (hs) { x += hs[0]; y += hs[1]; }   // a flinch stays on its shadow (game.js H3_HIT)
  const B = h3Box(useClip), C = B.w, H = B.h, dir = e.sect || 0, X = Math.round(x - B.x), Y = Math.round(y - B.y);
  const F = !N3.wholeOnly && L.outfit !== 'royal' ? n3Figure(e) : null, cell = F && n3FigureFrame(e, F, clip, fr, dir);
  if (cell) {   // the one-source figure (n3Figure): exactly what the paper doll paints
    g.imageSmoothingEnabled = false; const sit = e.seated && clip === 'Idle' && !e.downed;
    const r = (e.ghost ? n3Ghost(cell[0]) : cell[0]).cut, f = cell[1];
    if (sit) { const sip = (GT * .35 + e.id * 1.9) % 6 < .45 ? -2 : 0, T0 = N3_SIT.top, HP = N3_SIT.hip, SD = N3_SIT.drop;
      figPart(g, r, f, 1, 1 + HP, C, 106 - HP + 2, X, Y + HP + SD, C, N3_SIT.legs); figPart(g, r, f, 1, 1 + T0, C, HP - T0, X, Y + T0 + SD + sip, C, HP - T0); }
    else g.drawImage(r.c, f * r.cw, 0, r.cw, r.ch, X - 1 + r.cx, Y - 1 + r.cy, r.cw, r.ch);
    return true;
  }
  if (e.ghost) g.globalAlpha = .6;
  g.imageSmoothingEnabled = false;
  const st = (L.shirt || L.trous) && job === L.job && !N3.noTint && useClip !== 'Death' ? n3Strip(L, useClip, dir, im) : null;
  const sit = e.seated && useClip === 'Idle' && !e.downed, SD = sit ? N3_SIT.drop : 0;
  if (sit) {   // sitting at an inn table (src/townlife.js lifeSit) from the standing Idle frame: head and body drop to the chair, the legs fold into a short stub, an arm-and-mug lift now and then
    const r = figRow(st || im, useClip, dir), sip = (GT * .35 + e.id * 1.9) % 6 < .45 ? -2 : 0, T0 = N3_SIT.top, HP = N3_SIT.hip;
    figPart(g, r, f, 0, HP, C, 106 - HP + 2, X, Y + HP + SD, C, N3_SIT.legs);
    figPart(g, r, f, 0, T0, C, HP - T0, X, Y + T0 + SD + sip, C, HP - T0);
  } else figBlit(g, st || im, useClip, f, dir, X, Y);
  const T = L.mat || {}, over = (j, it) => matOver(g, L.body, j, useClip, f, dir, it, X, Y + SD, false);   // overlays in their item's material (src/mattint.js)
  over(L.nj, T.neck); over(L.bj, T.belt); if (!sit) over(L.sj, T.shield); if (!e.downed && !sit) over(L.wj, T.weapon); over(L.hj, T.head);
  return true;
}
/* test and developer access */
globalThis.__NPC3D = { N3, N3F, look: n3Look, figure: n3Figure, clip: n3Clip, draw: drawNpc3D, outfitOf: n3OutfitOf, tint: n3Tint, helmJob: n3HelmJob, neckJob: n3NeckJob, beltJob: n3BeltJob, shieldJob: n3ShieldJob };
