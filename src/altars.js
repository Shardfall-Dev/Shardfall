/* ================= BLOOD ALTARS (SBX-10, vNEXT; docs/design/BLOOD_ALTARS.md) =================
   The rules are shared with the server (shared/altars.js, SF_ALTARS); this file puts the four altars into the world and runs their rites
   in the offline game:
     · genAltars (world generation, last of all, after the banner war's strongholds): each altar's stones are props drawn here (a slab,
       a ring of broken standing stones, four fire bowls and a dark stain); nothing blocks and no tile changes, so the terrain, every
       collider and every older prop, spawner and creature stay where they were (the export, tools/export-world.py, is unchanged but
       for the altars' spawners and bosses). A label on the world map names each altar.
     · altSpecies (with the other derived species, src/ecology.js ecoSpecies): the four bosses, each an existing creature (troll, ettin,
       lizardman, ogre) copied, scaled, painted through its sheet's colour mask and given the boss flag, like the dungeon bosses.
     · altTick (once a second): you step onto an idle altar's stones and the rite wakes; its creatures come out of the ring round it
       stage by stage (ALR.think), each death counts whoever dealt it, the boss rises after the fourth stage and its death cools the
       altar for an hour; with nobody alive near it for 90 s the rite fails and its creatures go. They are ordinary creatures with no
       spawner (never saved), so a reload finds every altar idle; their bodies are full loot like any other.
   Online the server runs the rites (server/src/world/altars.ts) and tells everyone in view each altar's state (combat { k: 'altar' }):
   altOnNews keeps it for the drawing and logs the altar's lines. ?altars=off leaves the rites out (the stones stay). */
const ALR = SF_ALTARS;
const ALT = { on: !/[?&#]altars=off\b/.test(location.search + location.hash), st: {}, mem: {}, net: {}, thinkAt: 0, stats: { woken: 0, spawned: 0, kills: 0, bosses: 0, won: 0, failed: 0 } };
const ALT_COL = { stone: ['#6e6862', '#55504a', '#3e3a36'], stain: 'rgba(70,8,10,.55)', fire: [255, 96, 40] };

/* ---------- the bosses: existing creatures, scaled and tinted (as src/giltmaw.js gmSpecies) ---------- */
function altSpecies() {
  for (const id in ALR.BOSSES) {
    const B = ALR.BOSSES[id]; if (MON[id] || !MON[B.base]) continue;
    MON[id] = Object.assign({}, MON[B.base], B.mon); delete MON[id].b2; delete MON[id].tame;   // a boss is never tamed
    ECO[id] = Object.assign({}, ecoP(B.base), { grp: [1, 1], resp: 0, terr: 8, hear: 10, agg: 1, hab: [], art: B.base + ' sheet, scaled and painted ' + B.tint + ' (altar boss)', boss: true });
    if (SPECIES_CLASS[B.base]) SPECIES_CLASS[id] = SPECIES_CLASS[B.base];
    if (CRE[B.base]) CRE[id] = CRE[B.base];
    if (SF.SK && SF.SK.CREATURE_DIFF) SF.SK.CREATURE_DIFF[id] = B.mon.diff;
  }
  altArt();
}
/* art: the base's own sheet shared through BALIAS, painted through its colour mask (Bestiary 2.0's variants); the sheet decodes only
   when one is on screen */
function altArt() {
  for (const id in ALR.BOSSES) {
    const B = ALR.BOSSES[id], a = BALIAS[B.base] || B.base; if (BALIAS[id] || !MON[id] || !(BESTIARY.src[a] && BMOB[a])) continue;
    const mask = !!(BESTIARY.mask && BESTIARY.mask[a]);
    BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: MON[id].n, variants: mask ? [{ id: 'natural' }, { id, primary: B.tint }] : undefined });
    MON[id].bsVari = mask ? 1 : 0;
  }
}

/* ---------- the stones (world generation: props only) ---------- */
const ALT_STONES = [[-2.4, -.6, 1.2], [-1.2, -2.5, .8], [1.4, -2.3, 1.3], [2.5, -.2, .6], [2.1, 1.9, 1.1], [-.4, 2.6, .7], [-2.3, 1.6, .9]];   // [dx, dy, height] round the slab; some fallen (low)
const ALT_BOWLS = [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]];
function genAltars() {
  for (const s of ALR.SITES) {
    const base = place('__lm', s.x, s.y, { d: s.x + s.y - 4.5 }); base.draw = altDrawGround; base.alt = s.id;
    const slab = place('__lm', s.x, s.y, { d: s.x + s.y }); slab.draw = altDrawSlab; slab.alt = s.id;
    ALT_STONES.forEach(([dx, dy, h], i) => { const p = place('__lm', s.x + dx, s.y + dy); p.draw = altDrawStone; p.alt = s.id; p.sh = h; p.k = i; });
    ALT_BOWLS.forEach(([dx, dy], i) => { const p = place('__lm', s.x + dx, s.y + dy); p.draw = altDrawBowl; p.alt = s.id; p.k = i; });
    ANN.labels.push({ n: ALR.cap(s.n), x: s.x, y: s.y - 5, minor: true });
  }
}
/* what the altar shows: online the server's word, offline the rite here */
function altView(id) {
  const s = ALR.byId(id); if (!s) return null;
  if (typeof ONW !== 'undefined' && ONW) { const v = ALT.net[id]; return v && GT - v.at < ALR.CFG.stateEvery * 3 + 2 ? v : { ph: v && v.ph === 'cool' ? 'cool' : 'idle', stage: 0, kills: 0, need: 0 }; }
  return ALR.view(s, ALT.st[id] || ALR.fresh(), GT);
}
function altFires(v) { return !v ? 0 : v.ph === 'rite' ? v.stage + 1 : v.ph === 'boss' ? 4 : 0; }
function altDrawGround(g, p) {
  const s = ALR.byId(p.alt), v = altView(p.alt), X = SX(s.x, s.y), Y = SY(s.x, s.y);
  g.fillStyle = 'rgba(60,54,48,.55)'; g.beginPath(); g.ellipse(X, Y, 4.2 * HW, 4.2 * HH, 0, 0, 7); g.fill();   // the old paving
  g.strokeStyle = 'rgba(30,26,22,.5)'; g.lineWidth = 1; for (let k = 0; k < 9; k++) { const a = k * .698; g.beginPath(); g.moveTo(X + Math.cos(a) * 30, Y + Math.sin(a) * 15); g.lineTo(X + Math.cos(a) * 128, Y + Math.sin(a) * 64); g.stroke(); }
  const pulse = v && (v.ph === 'rite' || v.ph === 'boss') ? .5 + .5 * Math.sin(GT * (v.ph === 'boss' ? 5 : 2.5)) : 0;
  g.fillStyle = v && v.ph === 'cool' ? 'rgba(30,22,22,.5)' : `rgba(${90 + pulse * 70 | 0},8,10,${.45 + pulse * .25})`; g.beginPath(); g.ellipse(X + 6, Y + 3, 2.2 * HW, 2.2 * HH, 0, 0, 7); g.fill();   // the stain
}
function altDrawSlab(g, p) {
  const v = altView(p.alt), X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), [c0, c1, c2] = ALT_COL.stone;
  annShadow(g, X + 4, Y + 4, 38, 15);
  annPoly(g, c2, [[X - 34, Y], [X, Y + 17], [X, Y + 9], [X - 34, Y - 8]]); annPoly(g, c1, [[X, Y + 17], [X + 34, Y], [X + 34, Y - 8], [X, Y + 9]]);
  annPoly(g, c0, [[X - 34, Y - 8], [X, Y + 9], [X + 34, Y - 8], [X, Y - 25]]);
  g.strokeStyle = 'rgba(20,16,14,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X - 12, Y - 18); g.lineTo(X - 2, Y - 6); g.lineTo(X + 10, Y - 2); g.stroke();   // the crack
  const live = v && (v.ph === 'rite' || v.ph === 'boss');
  g.fillStyle = live ? `rgba(${170 + 60 * Math.sin(GT * 4) | 0},20,24,.85)` : v && v.ph === 'cool' ? 'rgba(40,20,20,.7)' : 'rgba(110,16,18,.6)';
  g.beginPath(); g.ellipse(X - 2, Y - 8, 14, 6, 0, 0, 7); g.fill();   // blood on the slab
  if (live) for (let k = 0; k < 3; k++) { const t = (GT * .6 + k / 3) % 1; g.fillStyle = `rgba(200,40,40,${.5 * (1 - t)})`; g.beginPath(); g.arc(X - 2 + Math.sin(t * 7 + k) * 6, Y - 12 - t * 50, 2 + t * 5, 0, 7); g.fill(); }
}
function altDrawStone(g, p) {
  const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), h = Math.round(p.sh * 40), w = 9 + (p.k % 3) * 2, [c0, c1, c2] = ALT_COL.stone;
  annShadow(g, X + 4, Y + 2, w + 4, 6);
  if (p.sh < .75) { annPoly(g, c1, [[X - w - 8, Y - 2], [X + w + 6, Y + 4], [X + w + 4, Y - 6], [X - w - 6, Y - 12]]); g.fillStyle = c0; g.fillRect(X - w - 4, Y - 12, 2 * w + 6, 4); return; }   // fallen
  annPoly(g, c2, [[X - w, Y], [X, Y + 4], [X, Y - h + 2], [X - w + 2, Y - h + 6]]); annPoly(g, c1, [[X, Y + 4], [X + w, Y], [X + w - 2, Y - h + 6], [X, Y - h + 2]]);
  annPoly(g, c0, [[X - w + 2, Y - h + 6], [X, Y - h + 2], [X + w - 2, Y - h + 6], [X + 1, Y - h - 2]]);
  g.fillStyle = 'rgba(120,20,20,.55)'; g.fillRect(X - 3, Y - h + 14, 2, Math.max(4, h - 24));   // a red rune cut down its face
}
function altDrawBowl(g, p) {
  const v = altView(p.alt), X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)), lit = p.k < altFires(v);
  annShadow(g, X, Y + 2, 10, 4); g.fillStyle = '#3a3430'; g.fillRect(X - 3, Y - 14, 6, 14); g.fillStyle = '#4e4640'; g.beginPath(); g.ellipse(X, Y - 15, 9, 4, 0, 0, 7); g.fill();
  if (!lit) { g.fillStyle = v && v.ph === 'cool' ? 'rgba(60,40,36,.8)' : 'rgba(40,30,28,.9)'; g.beginPath(); g.ellipse(X, Y - 16, 6, 2.5, 0, 0, 7); g.fill(); return; }
  const big = v.ph === 'boss' ? 1.6 : 1, fl = .5 + .5 * Math.sin(GT * 11 + p.k * 1.7);
  g.fillStyle = 'rgba(255,90,40,.22)'; g.beginPath(); g.ellipse(X, Y - 16, 22 * big, 11 * big, 0, 0, 7); g.fill();
  g.fillStyle = `rgba(255,${110 + fl * 90 | 0},40,.95)`; g.beginPath(); g.moveTo(X - 6 * big, Y - 16); g.quadraticCurveTo(X, Y - 16 - (16 + fl * 8) * big, X + 6 * big, Y - 16); g.fill();
  g.fillStyle = 'rgba(255,230,150,.9)'; g.beginPath(); g.moveTo(X - 2.5, Y - 16); g.quadraticCurveTo(X, Y - 22 - fl * 5, X + 2.5, Y - 16); g.fill();
}

/* ---------- the rites (offline) ---------- */
function altReset() { ALT.st = {}; ALT.mem = {}; for (const s of ALR.SITES) { ALT.st[s.id] = ALR.fresh(); ALT.mem[s.id] = { list: [], boss: null }; } }
const altLiving = () => P && !P.ghost && P.hp > 0;
function altStand(x, y) { const tx = Math.floor(x), ty = Math.floor(y); return tx > 0 && ty > 0 && tx < W - 1 && ty < H - 1 && !levelAt(tx, ty) && !protAt(tx, ty) && canStand({ kind: 'mon' }, x, y); }
function altTell(s, text, col) { if (text && P && Math.hypot(P.x - s.x, P.y - s.y) <= ALR.CFG.tellR) log(text, col || '#ff8a6a'); }
function altCall(s, type, pts, boss) {
  const d = MON[type]; if (!d) return null;
  for (const [x, y] of pts) {
    if (!altStand(x, y)) continue;
    const m = addEnt({ kind: 'mon', type, name: d.n, x, y, hp: d.hp, max: d.hp, state: 'idle', home: { x: s.x, y: s.y }, sect: 0, ward: d.ward || 0 });
    m.altar = s.id; m.fedAt = GT + 1e6; if (boss) m.altarBoss = true;   // fed: the altar's creatures hunt no deer, they keep to the altar's foes (ecology.js ecoHungry)
    if (!VFX.arrive(x, y, boss ? 1.5 : .85)) FX.push({ k: 'boom', x, y, r: boss ? 1.4 : .7, t0: GT, dur: .5 }); try { sndAt('combat.warn', m, { gain: .5 }); } catch (e) { }
    ALT.stats.spawned++; return m;
  }
  return null;
}
function altDo(s, st, M, a) {
  const C = ALR.CFG;
  if (a.do === 'wake') { ALT.stats.woken++; altTell(s, ALR.lineOf(s, a), '#ff6a5a'); return; }
  if (a.do === 'stage') { altTell(s, ALR.lineOf(s, a), '#ffb070'); return; }
  if (a.do === 'spawn') { const m = altCall(s, a.type, ALR.spots(s, st.serial), false); if (m) M.list.push(m); else ALR.unspawn(st, false); return; }
  if (a.do === 'boss') { const m = altCall(s, a.type, ALR.bossSpots(s), true); if (!m) { ALR.unspawn(st, true); return; } M.boss = m; ALT.stats.bosses++; altTell(s, ALR.lineOf(s, a, MON[a.type].n), '#ff4a4a'); try { say(m, '*a roar that shakes the stones*', 3); } catch (e) { } return; }
  if (a.do === 'fail') { ALT.stats.failed++; for (const e of M.list.concat(M.boss ? [M.boss] : [])) if (!e.dead && !e.gone) rmEnt(e); M.list = []; M.boss = null; altTell(s, ALR.lineOf(s, a), '#c8b0a0'); return; }
  if (a.do === 'won') { ALT.stats.won++; altTell(s, ALR.lineOf(s, a), '#ffe08a'); return; }
  void C;
}
function altTick() {
  if (!ALT.on || !P || GT < ALT.thinkAt) return; ALT.thinkAt = GT + 1;
  if (!ALT.st[ALR.SITES[0].id]) altReset();
  for (const s of ALR.SITES) {
    const st = ALT.st[s.id], M = ALT.mem[s.id];
    /* deaths first: any hand */
    for (const e of M.list) if (e.dead && !e._altCounted) { e._altCounted = true; ALT.stats.kills++; ALR.killed(s, st, GT, false); }
    M.list = M.list.filter(e => !e.dead && !e.gone && e.hp > 0);
    if (M.boss && (M.boss.dead || M.boss.gone || M.boss.hp <= 0)) { const b = M.boss; M.boss = null; if (b.dead) for (const a of ALR.killed(s, st, GT, true)) altDo(s, st, M, a); else if (st.ph === 'boss') ALR.unspawn(st, true); }
    const d = P ? Math.hypot(P.x - s.x, P.y - s.y) : 1e9;
    if (st.ph === 'idle' && d > ALR.CFG.holdR) continue;   // nothing to do far from an idle altar
    const sense = { wake: altLiving() && d <= ALR.CFG.wakeR, near: altLiving() && d <= ALR.CFG.holdR, alive: M.list.length, boss: !!M.boss };
    for (const a of ALR.think(s, st, GT, sense)) altDo(s, st, M, a);
  }
}
/* tapping the altar's slab (game.js interact): what it is and what state it is in */
function altNear(x, y) { for (const s of ALR.SITES) if (Math.hypot(x - s.x, y - s.y) < 2.6) return s; return null; }
function altLook(s) {
  const v = altView(s.id); if (!v) return;
  if (v.ph === 'cool') log(ALR.LINES.cold(ALR.cap(s.n)), '#c8b0a0');
  else if (v.ph === 'rite') log(`${ALR.cap(s.n)} burns: fire ${v.stage + 1} of 4, ${v.kills} of ${v.need} of its creatures slain.`, '#ffb070');
  else if (v.ph === 'boss') log(`${ALR.cap(s.n)} burns with all four fires: its champion is abroad.`, '#ff6a5a');
  else log(ALR.LINES.idle(ALR.cap(s.n)), '#e8d8b0');
}

/* the interact key beside an altar's slab (src/anniabreen.js annInteract offline, src/online.js owInteract online): never in the way of
   remains lying there (the boss falls on the stones) */
function altInteract() {
  if (!P || P.ghost) return false; const s = altNear(P.x, P.y); if (!s) return false;
  const bodies = typeof ONW !== 'undefined' && ONW ? [...ONW.remotes.values()] : ents;
  if ((P.sel && P.sel.kind === 'corpse') || bodies.some(e => e.kind === 'corpse' && Math.hypot(e.x - P.x, e.y - P.y) < 2.5)) return false;
  altLook(s); return true;
}

/* ---------- online: the server's word (server/src/world/altars.ts, combat { k: 'altar', id, ph, stage, kills, need, left, msg? }) ---------- */
function altOnNews(p) {
  if (!ALR.viewOk(p)) return;
  ALT.net[p.id] = { ph: p.ph, stage: p.stage, kills: p.kills | 0, need: p.need | 0, left: p.left | 0, at: GT };
  if (typeof p.msg === 'string' && p.msg) { log(p.msg, p.ph === 'cool' ? '#ffe08a' : p.ph === 'idle' ? '#c8b0a0' : '#ff8a6a'); try { if (p.ph === 'rite' || p.ph === 'boss') snd('combat.warn'); } catch (e) { } }
}
function altDev() { return { on: ALT.on, st: JSON.parse(JSON.stringify(ALT.st)), alive: Object.fromEntries(ALR.SITES.map(s => [s.id, (ALT.mem[s.id] || { list: [] }).list.length])), boss: Object.fromEntries(ALR.SITES.map(s => [s.id, !!(ALT.mem[s.id] || {}).boss])), net: ALT.net, stats: ALT.stats }; }
Object.assign(window.__SF, { ALR, ALT, altTick, altDev, altReset, altView, altOnNews, altNear, altLook, altInteract, altSpecies, genAltars });   // for the browser suites (tests/world-smoke/altars.py)
