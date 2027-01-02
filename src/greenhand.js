/* ================= GREENHAND (owner decision 2026-12-06, docs/design/GREENHAND.md) =================
   The game's side of the Greenhand standing (rules in shared/greenhand.js, SF_GREENHAND): a new character's first 5 hours of
   play. Offline the standing is the character's (P.greenhand, saved with the character); online it is the account's and the
   server's word (src/online.js copies it from `you.gh`), so nothing here counts time online.
   Hooks: ecoSeesPlayer / ecoTargetable and the ambush (creatures hold back), damageMon (a blow struck first is self-defence),
   releaseHeld / effectOn / firstAid (no help for a grey or red: ghAidRefusal),
   playerDies (belongings kept, the ghost carried to a healer), lootGuard (another's kill), stealStart, armOn and legalAttack
   (no harming innocents), chatSay (renouncing), npRel (the green name), the Character page (time left). */
const GH = SF_GREENHAND;
const GHS = { notedAt: -99, armedAt: null };
/* just restored to life (shared/greenhand.js SPARE_S): creatures leave you be until the time is up or you attack; online the server keeps the time */
const ghSpared = () => !ONW && !!P && (P.sparedUntil || 0) > GT;
function ghSpareEnd() { if (!ghSpared()) return; P.sparedUntil = 0; log(GH.LINES.sparedOver, '#7ee08a'); }
const ghActive = () => !!P && GH.active(P.greenhand);
/* the creature m would go for you on sight: does it hold back? Not once you (or yours) struck it in the last minute, and never
   a quest's practice creature. note: tell the player (the classic journal line), at most every 8 s and once per creature. */
function ghHeld(m, note) {
  if (m && !m.quest && ghSpared()) return true;   // just restored at a shrine: left alone, and nothing to say
  if (!ghActive() || !m || m.quest || GT - (m.ghStruck ?? -1e9) < 60) return false;
  if (note && !m.ghNoted && GT - GHS.notedAt > 8) { m.ghNoted = true; GHS.notedAt = GT; log(GH.LINES.held((MON[m.type] || {}).n || m.name || 'creature'), '#7ee08a'); }
  return true;
}
/* a counted second of play (offline only); the end is said once */
function ghTick(dt) {
  if (ONW || !P || !P.greenhand) return;
  if (GH.tick(P.greenhand, dt)) { log(GH.LINES.ended, '#ffe08a'); refreshHud(); save(); }
}
/* belongings kept, the ghost carried to the nearest healer or shrine (playerDies) */
function ghDeath() {
  if (!ghActive()) return false;
  const where = nearestRes(); if (where) { const sp = restSpot(where.x, where.y, where.x, where.y + 1.2, 1, 2.4); P.x = sp.x; P.y = sp.y; P.nav = null; }
  log(GH.LINES.death, '#7ee08a'); return true;
}
/* remains of a creature someone else killed (lootGuard): '' when you may loot */
function ghLootRefusal(c) {
  if (!c || !c.mon || c.byP) return '';
  return GH.lootRefusal({ looter: 'you', looterGh: ghActive(), killer: c.killKind === 'npc' || c.killKind === 'remote' ? 'someone' : null, killerGh: false, ago: GT - (c.t0 || 0) }) || '';
}
/* a person you may not strike as a Greenhand: an innocent you have no right over (Trammel-like rules for the newcomer) */
function ghHarmRefusal(t) {
  if (!ghActive() || !t || t.kind === 'mon') return '';
  if (t.kind === 'remote') return GH.harmRefusal(true, false);
  if (!lawHuman(t) || notoOf(t) !== 'innocent' || LAW.rights(aidOf(P), aidOf(t), GT)) return '';
  return 'A Greenhand may not attack the innocent.';
}
/* owner, 2026-12-17: a Greenhand may not help a criminal or a murderer (heal, cure, boon, ward, bandage, return to life). '' when
   you may; else the prompt (how to give the standing up), told in the journal and over your head */
function ghAidRefusal(t) {
  if (!ghActive() || !t || t === P || t.kind === 'mon' || t.kind === 'pet' || t.summon) return '';
  const why = GH.aidRefusal(true, notoOf(t)); if (!why) return '';
  if (typeof floater === 'function') floater(P.x, P.y, 'Greenhand', GH.COLOR);
  return why;
}
/* the revoking line (chatSay): said twice within 30 s; offline decided here, online by the server. true when the line was the renouncing one */
function ghSaid(text) {
  if (!GH.isRenounce(text)) return false;
  if (ONW) { if (CHAT.net) CHAT.net(String(text)); return true; }   // online the server hears it (server/src/realtime/gateway.ts) and answers; past the repeat guard, as it is said twice
  const r = P && P.greenhand ? GH.renounce(P.greenhand, GT, GHS.armedAt) : null;
  if (!r) { log(GH.LINES.notOne, '#b6a68a'); return true; }
  if (r === 'armed') { GHS.armedAt = GT; log(GH.LINES.armed, '#ffb070'); return true; }
  GHS.armedAt = null; log(GH.LINES.renounced, '#ffe08a'); refreshHud(); save(); return true;
}
/* the Character page line */
function ghLine() {
  if (!P || !P.greenhand) return '';
  if (ghActive()) return `<div class="note gh">Greenhand: ${GH.leftText(P.greenhand)} of protection left. Say “${GH.RENOUNCE_LINE}” twice to give it up for good.</div>`;
  return '';
}
/* what a death in the wilds costs you as you stand now (QA-06, 2026-12-29): the map's legend, the journal and the gate all told a Greenhand, who keeps
   everything, that they would lose it. For anyone else '' here, and full loot in the text that asks */
const ghKeeps = () => ghActive() ? `As a Greenhand you keep your belongings there too, for ${GH.leftText(P.greenhand)} more of play.` : '';
/* load: a save from before the rule is a veteran; a damaged value never grants protection */
function ghLoad(c) { P.greenhand = c && c.greenhand !== undefined ? GH.clean(c.greenhand) : GH.veteran(); }
window.__GH = { ghActive, ghHeld, ghTick, ghLootRefusal, ghSaid, ghHarmRefusal, ghAidRefusal, GHS };   // tests (tests/greenhand-smoke)
