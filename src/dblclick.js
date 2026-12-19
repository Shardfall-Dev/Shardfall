/* The classic double-click on the world (owner, 2026-12-19: "double click to attack must work, double click to loot, double click to talk"),
   offline and online. A single click keeps doing exactly what it did; the second click on the same thing within half a second does:
     a hostile creature: Attack (takes the combat stance first), through the same path as Attack Last Hostile (src/targeting.js tgtAttack);
     remains: open them (a single click already does, so the second click does it again or says to walk closer);
     a person (townsfolk, a keeper, a trainer, a quest giver) in peace: talk when in reach, otherwise their paper doll, as before;
     in war mode a person you double-click is attacked (an innocent asks twice, as Attack always does);
     another player: in peace their paper doll, in war Attack (the PvP law asks first for an innocent);
     a pet (your own horse included) is left to the single-click path, whose second tap mounts your own horse (src/mounts.js rideDbl).
   Nothing here decides a rule: each case calls the very function a key or button calls, and online that is the server's command. */
const DC = { e: null, t: 0, x: 0, y: 0, last: '' };
const DC_MS = 500, DC_PX = 30;
function dcWhat(e) {   // what a double-click on e does now: 'attack', 'talk', 'doll', 'loot' or '' (left to the single-click path)
  if (!e || !P) return '';
  const on = typeof ONW !== 'undefined' && !!ONW;
  if (e.kind === 'corpse') return 'loot';
  if (e.kind === 'pet') return on && typeof owTheirPet === 'function' && owTheirPet(e) && P.war ? 'attack' : '';   // your own horse: rideDbl in the base tap (src/mounts.js); one mount handler only
  if (e.kind === 'mon') { if (on) return e.ownedBy ? (P.war ? 'attack' : '') : (e.hp > 0 ? 'attack' : ''); if (typeof isAlly === 'function' && isAlly(e)) return ''; return alive(e) ? 'attack' : ''; }
  if (e.kind === 'remote') return P.war ? 'attack' : 'doll';
  if (e.kind === 'npc') { if (P.war) return 'attack'; return dist(e, P) <= 2.5 ? 'talk' : 'doll'; }
  return '';
}
function dcRun(e) {
  const what = dcWhat(e), on = typeof ONW !== 'undefined' && !!ONW; DC.last = what;
  if (what === 'attack') { if (P.armed && (P.armT || P.sel) === e) return true; tgtAttack(e); return true; }
  if (what === 'doll') return typeof openPaperdoll === 'function' && openPaperdoll(e);
  if (what === 'talk') { P.sel = e; if (on) { if (e.guard) owGuardTalk(e); else if (e.folk) owFolkTalk(e); else owOpenCounter(e); } else talk(e); return true; }
  if (what === 'loot') { P.sel = e; if (on) { if (ONW.items) owOpenRemains(e); return true; } if (dist(e, P) <= 2.2) { openCorpse(e); return true; } log('Walk next to the remains to loot them.'); return true; }
  return false;
}
{ const base = tapWorld; tapWorld = function (sx, sy) {
  const on = typeof ONW !== 'undefined' && !!ONW;
  const busy = !P || P.ghost || (typeof CHAT !== 'undefined' && CHAT.open) || AIM || P.held || (typeof PICKT !== 'undefined' && PICKT) || (on && typeof HSU !== 'undefined' && HSU.on);
  if (busy) { DC.e = null; return base(sx, sy); }
  const w = screenToWorld(sx, sy), h = hitEnts(w.wx, w.wy), e = h.length ? h[0] : null, now = performance.now();
  if (e && DC.e === e && now - DC.t < DC_MS && Math.hypot(sx - DC.x, sy - DC.y) < DC_PX) { DC.e = null; if (dcRun(e)) { try { refreshHud(); } catch (_) { } return; } return base(sx, sy); }
  DC.e = e; DC.t = now; DC.x = sx; DC.y = sy; return base(sx, sy);
}; }
if (window.__SF) Object.assign(window.__SF, { DC, dcWhat, dcRun });   // tests/keys-smoke/dblclick.py
