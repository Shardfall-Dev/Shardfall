<script>
/* Shardfall overhead names (SF.NAMEPLATE) — v0.58, Bestiary 2.0 priority 0 (docs/art/BESTIARY_V2_PRODUCTION_PLAN.md).
   Every visible actor carries a readable name over its head by default: you, townsfolk, merchants, guards, adventurers,
   outlaws, creatures, wildlife, pets, the hireling and summons. This module is pure (no DOM, no Canvas, no game state):
     · clean(text)        a name made safe to draw: no control or bidi-override characters, one line, at most MAX characters
     · relation(facts)    the colour and the text tag for an actor from the facts the game passes in (notoriety, ownership,
                          hostility). Colour is never the only sign of an important status: criminals, murderers, tame,
                          summoned and hireling actors also get a word in brackets.
     · visible(facts)     the visibility rule: hidden, invisible, not drawn this frame, dead and gone actors get no label,
                          and a ghost sees only its own; your own label stays while you hide (dimmed, tagged)
     · layout(labels)     deterministic overlap resolution in screen space: labels are placed in priority order and a label
                          that would overlap one already placed moves up in small steps, so crowds stay readable
   The game (src/game.js, drawOverlay) measures each actor's real drawn sprite top every frame and draws the labels in one
   screen-space pass after the world, at a fixed CSS pixel size, so zoom, phone screens and device pixel ratio do not shrink them. */
(function (root) {
'use strict';
const SF = root.SF || (root.SF = {});
const NP = { VERSION: '1.0.0', MAX: 24 };

/* restrained colours, close to the classic notoriety hues the law already uses (src/law.js NOTO_COLOR) */
NP.COLORS = {
  innocent: '#5aa8ff',   // blue: people you may not attack without becoming a criminal
  criminal: '#b8b8b8',   // grey: criminals, anyone may attack them
  murderer: '#ff5a48',   // red: murderers and outlaws
  greenhand: '#3fd46a',  // green: a Greenhand, a new player under the realm's protection (shared/greenhand.js)
  ally: '#4fd08a',       // green: your guild and its allies (MP-08c, online)
  enemy: '#ff9a3c',      // orange: a guild at war with yours (MP-08c, online): may be fought anywhere without crime
  owned: '#7ee08a',      // green: your pets, summons and your hireling
  hostile: '#ff7a5a',    // red-orange: a creature that will attack you (or is fighting you or yours)
  neutral: '#c8c8c8',    // grey: wildlife and creatures that leave you alone
  boss: '#ffa040',       // orange: bosses
  corpse: '#d8d0c0'
};
NP.TAGS = { enemy: '(enemy)', greenhand: '(Greenhand)', criminal: '(criminal)', murderer: '(murderer)', tame: '(tame)', summoned: '(summoned)', hireling: '(hireling)', hidden: '(hidden)', ghost: '(ghost)', guide: '(guide)' };

// eslint-disable-next-line no-control-regex
const BAD = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿\ud800-\udfff]/gu;
NP.clean = function (s, max) {
  max = max || NP.MAX; let t = String(s == null ? '' : s).replace(BAD, '').replace(/\s+/g, ' ').trim();
  const cps = Array.from(t); if (cps.length > max) t = cps.slice(0, max - 1).join('').trimEnd() + '…';
  return t;
};

/* facts: { self, kind, noto ('innocent'|'criminal'|'murderer'|null), owned, foreign, summon, hireling, hostile, boss, hidden, ghost, greenhand, guild ('guild'|'ally'|'enemy'|null, MP-08c), guide (UOR-9c: a Greenhand guide) } */
NP.relation = function (f) {
  f = f || {}; let rel, tag = null;
  if (f.kind === 'corpse') rel = 'corpse';
  else if (f.owned && !f.self) { rel = 'owned'; tag = f.summon ? NP.TAGS.summoned : f.hireling ? NP.TAGS.hireling : NP.TAGS.tame; }
  else if (f.foreign) { rel = f.hostile ? 'hostile' : 'neutral'; if (f.summon) tag = NP.TAGS.summoned; }   // another player's pet or summon: never your green, and red only when it is after you or hears nobody
  else if (f.noto) { rel = NP.COLORS[f.noto] ? f.noto : 'innocent'; if (rel === 'criminal' || rel === 'murderer') tag = NP.TAGS[rel]; else if (f.guild === 'enemy' && !f.greenhand) { rel = 'enemy'; tag = NP.TAGS.enemy; } else if (f.guild === 'guild' || f.guild === 'ally') rel = 'ally'; else if (f.greenhand && !f.ghost) { rel = 'greenhand'; tag = NP.TAGS.greenhand; } }   // MP-08c: grey and red first, as in the classic order
  else if (f.kind === 'mon') rel = f.boss ? 'boss' : f.hostile ? 'hostile' : 'neutral';
  else rel = 'neutral';
  if (f.guide && !tag && !f.ghost && (rel === 'innocent' || rel === 'ally')) tag = NP.TAGS.guide;   // UOR-9c: a guide a Greenhand can find in a crowd
  if (f.self && f.hidden) tag = tag ? tag + ' ' + NP.TAGS.hidden : NP.TAGS.hidden;
  if (f.ghost && !tag) tag = NP.TAGS.ghost;
  return { rel, color: NP.COLORS[rel], tag };
};

/* facts: { self, gone, dead, hidden, invisible, drawn, viewerGhost } */
NP.visible = function (f) {
  if (!f || f.gone || f.dead || !f.drawn) return false;
  if (f.self) return true;
  if (f.viewerGhost || f.hidden || f.invisible) return false;
  return true;
};

/* labels: [{ x, y (bottom edge, screen px), w, h, pri (lower first), d (distance, tie break), key (stable id) }].
   Sets oy (how far the label moved up) and crowded (true when it still overlaps after maxShift moves).
   The order is total and does not depend on the input order, so the same scene always lays out the same way. */
NP.order = (a, b) => (a.pri - b.pri) || (a.d - b.d) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
NP.layout = function (labels, opt) {
  opt = opt || {}; const gap = opt.gap == null ? 1 : opt.gap, maxShift = opt.maxShift || 6, n = opt.n == null ? labels.length : opt.n;
  const L = n === labels.length ? labels : labels.slice(0, n); L.sort(NP.order);
  for (let i = 0; i < L.length; i++) {
    const a = L[i]; let bot = a.y, top = bot - a.h, k = 0, hit = true;
    while (hit && k <= maxShift) {
      hit = false;
      for (let j = 0; j < i; j++) { const b = L[j], bb = b.y - b.oy, bt = bb - b.h;
        if (Math.abs(a.x - b.x) * 2 < a.w + b.w + gap * 2 && top < bb + gap && bot > bt - gap) { bot = bt - gap; top = bot - a.h; hit = true; k++; break; } }
    }
    a.oy = a.y - bot; a.crowded = hit;
  }
  return L;
};

SF.NAMEPLATE = NP;
if (typeof module !== 'undefined' && module.exports) module.exports = NP;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
