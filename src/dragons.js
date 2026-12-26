/* ================= DRAGONS (vNEXT; owner 2026-12-23: "Do dragons but we do them prelaunch"; docs/design/DRAGONS.md) =================
   The numbers and rules are shared with the server (shared/dragons.js, SF_DRAGONS); this file is the game's side of them:
     · drgSpecies (with the other derived species, src/ecology.js ecoSpecies): the three breeds enter MON and ECO, always, so that a tame
       dragon in a save is never lost;
     · genDragons (world generation, last of all): the eleven lairs' spawners, only while DRG.on. Nothing else in the world moves;
     · the wild ones' flight and breath in the offline game (drgFly, drgBreath, called by src/game.js aiMon), and a tame one's breath
       (drgPetBreath, petTick). Online the server decides and drgNews keeps what it tells for the drawing;
     · drawing: the cone of a breath that is coming, the breath itself, and the lift of one that flies.
   DRG.on is off until the real art is in (?dragons=on turns the lairs on). Until then a dragon wears the giant serpent's sheet in its
   own colour, for testing only: no player meets one. The breath is drawn by the new spell effects (VFX.breath). */
const DRR = SF_DRAGONS;
const DRG = { on: /[?&#]dragons=on\b/.test(location.search + location.hash), base: 'giant_serpent', stats: { soar: 0, land: 0, breaths: 0 } };
const DRG_COL = { fire: ['255,120,40', '255,214,120'], frost: ['130,190,240', '236,248,255'] };

/* ---------- the breeds ---------- */
function drgSpecies() {
  const base = MON[DRG.base];
  for (const id of DRR.types()) {
    const B = DRR.BREEDS[id]; if (MON[id]) continue;
    MON[id] = Object.assign({}, B.mon, { col: B.tint, h: Math.round(base.h * B.mon.size / base.size), artScale: base.artScale * B.mon.size / base.size, tame: SF.SK.TAME_MIN[id], bite: B.bite, flies: !!B.flies, _x2: 1 });   // _x2: the creature-damage doubling is already in the table
    ECO[id] = Object.assign({}, B.eco, { hab: ['mountain'], art: DRG.base + ' sheet, scaled and painted ' + B.tint + ' (stand-in until the dragon model)', snd: null, sndNote: 'no take yet' });
    if (SF.SK.CREATURE_DIFF) SF.SK.CREATURE_DIFF[id] = B.mon.diff;
    const a = BALIAS[DRG.base] || DRG.base, mask = !!(BESTIARY.mask && BESTIARY.mask[a]);
    if (!BALIAS[id] && BESTIARY.src[a] && BMOB[a]) { BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: MON[id].n, variants: mask ? [{ id: 'natural' }, { id, primary: B.tint }] : undefined }); MON[id].bsVari = mask ? 1 : 0; }
  }
}
/* ---------- the lairs (after every older spawner; the export, tools/export-world.py, leaves them out: the server adds its own) ---------- */
function genDragons() {
  if (!DRG.on) return;
  for (const s of DRR.spawners()) SPAWNS.push({ type: s.type, x: s.x, y: s.y, r: s.r, max: 1, pack: 1, n: 0, next: 0, region: 'lair:' + s.key, eco: 1, back: s.back, drg: s.key });
}

/* ---------- offline: flight, for show (server: creatures.ts flight) ---------- */
/* true while it is in the air, where it does nothing else and nothing can reach it: it comes down well before anyone is in range */
function drgFly(m) {
  const F = DRR.FLIGHT, near = !P.ghost && !P.hidden && dist(m, P) < F.near;
  if (m.aloft) { if (near || m.target) drgLand(m); return !!m.aloft; }
  if (m.landT > GT) { m.speed = 0; return !m.target; }
  if (near || m.state !== 'idle' || m.hp < m.max || m.lured || m.taming > GT) { m.calmAt = GT; return false; }
  if (m.calmAt === undefined) m.calmAt = GT;
  if (GT - m.calmAt < F.quiet) return false;
  drgSoar(m); return true;
}
function drgSoar(m) { m.aloft = true; m.flyT = GT; m.speed = 0; m.nav = null; DRG.stats.soar++; }
function drgLand(m) { if (!m.aloft) return; m.aloft = false; m.flyT = GT; m.landT = GT + DRR.FLIGHT.landing; m.calmAt = GT; DRG.stats.land++; }
/* how far up it is drawn: 0 on the ground, 1 circling (it takes the landing's time each way) */
function drgLift(m) { if (m.flyT === undefined) return m.aloft ? 1 : 0; const k = cl((GT - m.flyT) / DRR.FLIGHT.landing, 0, 1), s = k * k * (3 - 2 * k); return m.aloft ? s : 1 - s; }

/* ---------- offline: breath ---------- */
/* its fight's clock: never in the first seconds of one (m.r2At: when it may breathe again) */
function drgFight(m) { drgAsk(m); if (GT - (m.fightAt === undefined ? -99 : m.fightAt) > 2) m.r2At = Math.max(m.r2At || 0, GT + DRR.BREATH.first); m.fightAt = GT; }
/* a wild one starts to draw breath at you, your pet or your hireling: the cone is fixed from here on. true: it did */
function drgDraws(m, t) {
  drgFight(m);   // the clock starts here too: ecoThink may have begun this fight a moment ago, in this same tick (src/game.js aiMon)
  if (!(t === P || t.kind === 'pet' || isAlly(t)) || GT < (m.r2At || 0) || dist(m, t) > DRR.BREATH.len * .85 || !los(m, t)) return false;
  m.state = 'tele'; m.st = GT; m.mode = 'breath'; m.aim = dist(m, t) > .1 ? { x: t.x, y: t.y } : { x: m.x + 1, y: m.y }; faceToward(m, m.aim.x, m.aim.y); return true;
}
function drgBreath(m) {
  const b = MON[m.type].breath, dx = m.aim.x - m.x, dy = m.aim.y - m.y, dmg = DRR.breathDmg(b.dmg, m.hp, m.max); m.r2At = GT + DRR.BREATH.every; DRG.stats.breaths++;
  drgFx(m, m.aim.x, m.aim.y, b.el);   // (the log's word for it: game.js magicStrike)
  for (const v of [P, ...ents.filter(e => e.kind === 'pet' || isAlly(e))]) if (fighterAlive(v) && !(v === P && P.hidden) && DRR.inCone(m.x, m.y, dx, dy, v.x, v.y) && los(m, v)) magicStrike(m, v, dmg, DRR.BREATH.circle);
}
/* a tame one's breath, in place of a bite, at the one it was set on and nobody else. true: it breathed */
function drgPetBreath(p, t) {
  const b = SKD.petBase(MON[p.type], p.q).breath; if (!b) return false; drgFight(p); if (GT < p.r2At) return false;
  p.r2At = GT + DRR.BREATH.every; DRG.stats.breaths++; drgFx(p, t.x, t.y, b.el);
  const d = MON[t.type] || {}, R0 = d.resist !== undefined ? d.resist : cl(Math.round((d.diff || 30) - 15), 0, 100), res = R() < SF.MAGERY.resistChance(DRR.BREATH.circle, MON[p.type].diff, R0), k = DRR.breathDmg(b.dmg, p.hp, p.max);
  damageActor(t, Math.max(1, Math.round(rnd(k[0], k[1]) * (res ? .5 : 1))), 'spell', p); if (res) floater(t.x, t.y, 'resisted', '#c8a0ff'); return true;
}
/* the breath seen and heard, from m (its body a, where one is in view). The painted breath (src/spellfx.js VFX.breath) is stretched to the
   far end of the cone, which on screen is twice as long to the east as to the south; the cone stays under it, faint, as what truly burns.
   Until its picture has decoded, and with the old effects, the plain cone alone */
function drgFx(m, tx, ty, el, a) {
  const d = Math.hypot(tx - m.x, ty - m.y) || 1, L = DRR.BREATH.len, to = { x: m.x + (tx - m.x) / d * L, y: m.y + (ty - m.y) / d * L }, M = MON[(a || m).type];
  const mouth = Math.round((M ? M.h : 80) * .55), far = Math.hypot(SX(to.x, to.y) - SX(m.x, m.y), SY(to.x, to.y) - SY(m.x, m.y) + mouth);
  const drawn = drgReady(el) && VFX.breath(el, m, to, DRG_BREATH.sec, Math.max(.8, far / DRG_BREATH.px[el]), mouth);   // aimed away from the eye the way is short on screen: never a mere spark
  FX.push({ k: 'breath', x: m.x, y: m.y, tx, ty, el, t0: GT, dur: drawn ? DRG_BREATH.sec : .7, drawn }); try { sndAt('combat.blast', m); } catch (e) { }
}
/* its picture is large and decodes when first asked for: ask as soon as a dragon fights, lands or draws breath */
const DRG_BREATH = { sec: 1.1, px: { fire: 188, frost: 210 } };   // px: how far one of size 1 reaches on screen (sheet width less its mouth, times VFX.breath's 1.4)
const drgReady = el => typeof VFX !== 'undefined' && VFX.pxHas('breath_' + el);
const drgAsk = m => { const b = MON[m.type] && MON[m.type].breath; if (b) drgReady(b.el); };

/* ---------- online: what the server tells (src/online.js owCombat) ---------- */
function drgNews(p, a) {
  if (p.k === 'breath') { const m = a || { x: p.x, y: p.y }; if (a) { a.state = 'rec'; a.st = GT; a.impactT = GT; a.recUntil = GT + 1; } drgFx({ x: p.x, y: p.y, id: m.id }, p.tx, p.ty, p.el, a); return; }
  if (!a) return; drgAsk(a);
  if (p.k === 'soar') drgSoar(a); else drgLand(a);
}

/* ---------- drawing ---------- */
/* the cone on the ground, len metres long, in the world's own perspective */
function drgCone(g, x, y, tx, ty, len) {
  const a = Math.atan2(ty - y, tx - x), h = DRR.BREATH.half, n = 10; g.beginPath(); g.moveTo(SX(x, y), SY(x, y));
  for (let i = 0; i <= n; i++) { const b = a - h + 2 * h * i / n, px = x + Math.cos(b) * len, py = y + Math.sin(b) * len; g.lineTo(SX(px, py), SY(px, py)); }
  g.closePath();
}
/* a breath being drawn: the whole cone outlined, filling up until it comes */
function drgDrawTele(g, e) {
  drgAsk(e);
  const p = cl((GT - e.st) / DRR.BREATH.tele, 0, 1), L = DRR.BREATH.len; g.strokeStyle = `rgba(255,60,40,${.5 + p * .5})`; g.lineWidth = 2;
  drgCone(g, e.x, e.y, e.aim.x, e.aim.y, L); g.stroke(); g.fillStyle = `rgba(255,60,40,${.08 + p * .24})`; drgCone(g, e.x, e.y, e.aim.x, e.aim.y, L * p); g.fill();
}
function drgDrawBreath(g, f, p) {
  const [c0, c1] = DRG_COL[f.el] || DRG_COL.fire, L = DRR.BREATH.len * Math.min(1, p * 2.5), k = (1 - p) * (f.drawn ? .4 : 1); g.save();
  g.fillStyle = `rgba(${c0},${.55 * k})`; drgCone(g, f.x, f.y, f.tx, f.ty, L); g.fill(); g.fillStyle = `rgba(${c1},${.5 * k})`; drgCone(g, f.x, f.y, f.tx, f.ty, L * .6); g.fill(); g.restore();
}
/* one that flies is drawn off its own spot: [dx, dy] in world pixels, and its shadow left on the ground below it. null: on the ground */
function drgOffset(e) {
  const k = drgLift(e); if (k <= 0) return null; const c = DRR.circle(GT, k), ox = SX(c.dx, c.dy), oy = SY(c.dx, c.dy);
  if (k > .2) faceToward(e, e.x + c.fx, e.y + c.fy); return { ox, oy, up: c.h * HH * 2, k };
}
