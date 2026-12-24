/* ================= WILD PLACES (vNEXT; docs/design/WILD_PLACES.md) =================
   The places, foes, caches and goods are shared with the server (shared/wildplaces.js, SF_WILDPLACES); this file puts them into the world
   and runs the caches in the offline game:
     · wpSpecies (with the other derived species, src/ecology.js ecoSpecies): the sixteen named foes, each an existing creature copied,
       a little larger, tougher and painted through its sheet's colour mask, as the altars' bosses are, but with no boss flag.
     · genWildPlaces (world generation, after the altars): the pictures round each place and one spawner for each named foe. No tile
       changes and nothing blocks, so no older prop, spawner or collider moves and no house plot is lost.
     · wpTick (offline): each place's cache, a ground pile that fills again hours after it is taken (saved as wildPlaces, wall clock, as the
       rare spots are). Online the server runs them (server/src/world/wildplaces.ts).
     · wpNotice: the first time you come near a place its words are in the log; Interact beside its middle reads them again. Nothing is on
       the map: finding them is the point. */
const WPR = SF_WILDPLACES;
const WPL = { st: {}, next: 0, noticed: new Set() };

/* ---------- the named foes ---------- */
function wpSpecies() {
  for (const id in WPR.FOES) {
    const B = WPR.FOES[id], base = MON[B.base]; if (MON[id] || !base) continue;
    MON[id] = Object.assign({}, base, B.mon, { size: +(base.size * B.k).toFixed(3), h: Math.round((base.h || 80) * B.k), artScale: +((base.artScale || 1) * B.k).toFixed(3) }); delete MON[id].b2; delete MON[id].tame;
    ECO[id] = Object.assign({}, ecoP(B.base), { grp: [1, 1], social: 'solo', hours: 'always', temper: 'hostile', prey: [], flee: 0, terr: 7, agg: 1, resp: WPR.CFG.resp, hab: [], art: B.base + ' sheet, scaled and painted ' + B.tint + ' (a named foe)' }); delete ECO[id].sortie; delete ECO[id].night;
    if (SPECIES_CLASS[B.base]) SPECIES_CLASS[id] = SPECIES_CLASS[B.base];
    if (CRE[B.base]) CRE[id] = CRE[B.base];
    { const v = CREATURE_VOICE[B.base]; if (v) CREATURE_VOICE[id] = [v[0], +(v[1] * .88).toFixed(2), +(v[2] * 1.1).toFixed(2)]; }   // its kind's voice, a little deeper
    if (SF.SK && SF.SK.CREATURE_DIFF) SF.SK.CREATURE_DIFF[id] = B.mon.diff;
    const a = BALIAS[B.base] || B.base; if (BALIAS[id] || !(BESTIARY.src[a] && BMOB[a])) continue; const mask = !!(BESTIARY.mask && BESTIARY.mask[a]);
    BALIAS[id] = a; BMOB[id] = Object.assign({}, BMOB[a], { id, name: MON[id].n, variants: mask ? [{ id: 'natural' }, { id, primary: B.tint }] : undefined }); MON[id].bsVari = mask ? 1 : 0;
  }
}

/* ---------- the places (world generation: pictures and the foes' spawners) ---------- */
function genWildPlaces() {
  for (const s of WPR.SITES) for (const [id, dx, dy] of s.props) if (ENV_SPR[id]) place(id, s.x + dx, s.y + dy).wp = s.id;
  for (const s of WPR.spawners()) if (MON[s.type]) SPAWNS.push({ type: s.type, x: s.x, y: s.y, r: s.r, max: 1, pack: 1, n: 0, next: 0, region: 'place:' + s.site, eco: 1, wp: s.site });
}

/* ---------- the caches, offline ---------- */
const wpPile = s => ents.find(e => e.kind === 'corpse' && e.pile && !e.gone && e.wp === s.id && e.cont && e.cont.items.length && e.expires > GT) || null;
const wpCount = items => items.reduce((n, it) => n + (it.qty || 1), 0);
function wpPut(s, items, left) { const cont = SF.newContainer('pile'); cont.items = items; return addEnt({ kind: 'corpse', pile: true, name: s.c[0], wp: s.id, x: s.x, y: s.y, cont, expires: GT + left }); }
function wpTick() {
  if ((typeof ONW !== 'undefined' && ONW) || !P || GT < WPL.next) return; WPL.next = GT + 1; wpNotice();
  const now = rsNow();
  for (const s of WPR.SITES) {
    const st = WPL.st[s.id] || (WPL.st[s.id] = WPR.fresh(now, rsRng)), e = wpPile(s);
    const a = WPR.think(st, now, { n: e ? wpCount(e.cont.items) : 0, left: e ? e.expires - GT : 0, near: !P.ghost && Math.hypot(P.x - s.x, P.y - s.y) < WPR.CFG.clear }, rsRng); if (!a) continue;
    if (a.do === 'fade') e.expires = GT + a.left;
    else { const items = WPR.items(SF, s, rsRng); wpPut(s, items, WPR.CFG.life); st.n = wpCount(items); }
  }
}
function wpSave() { const o = {}; for (const s of WPR.SITES) { const st = WPL.st[s.id]; if (st) o[s.id] = [st.at, st.n === null ? 0 : st.n]; } return o; }
function wpLoad(o) {
  WPL.st = {}; WPL.next = 0; WPL.noticed.clear(); if (!o || typeof o !== 'object' || Array.isArray(o)) return;
  for (const s of WPR.SITES) { const v = o[s.id]; if (Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1])) WPL.st[s.id] = { at: v[0], n: v[1] > 0 ? v[1] : null }; }
}

/* ---------- what you see and read there (offline and online) ---------- */
function wpNotice() {
  if (!P || P.ghost) return; const s = WPR.near(P.x, P.y, WPR.CFG.noticeR); if (!s || WPL.noticed.has(s.id)) return;
  WPL.noticed.add(s.id); log(WPR.LINES.notice(s.n), '#ffe08a'); log(s.say, '#e8d8b0');
}
/* the interact key beside a place's middle: its words again; never in the way of a body or a cache lying there */
function wpInteract() {
  if (!P || P.ghost) return false; const s = WPR.near(P.x, P.y, WPR.CFG.lookR); if (!s) return false;
  const all = typeof ONW !== 'undefined' && ONW ? [...ONW.remotes.values()] : ents;
  if ((P.sel && P.sel.kind === 'corpse') || all.some(e => e.kind === 'corpse' && !e.gone && Math.hypot(e.x - P.x, e.y - P.y) < 2.5)) return false;
  log(s.say, '#e8d8b0'); return true;
}
/* a cache drawn as what it is (game.js drawPile): the picture for its name, or null for any other pile */
const wpArt = e => { const id = e && Object.prototype.hasOwnProperty.call(WPR.ART, e.name) ? WPR.ART[e.name] : null; return id && ENV_SPR[id] ? id : null; };
Object.assign(window.__SF, { WPR, WPL, wpTick, wpSave, wpLoad, wpPile, wpNotice, wpInteract, wpArt });   // for the browser suites (tests/world-smoke/wildplaces.py)
