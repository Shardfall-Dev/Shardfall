/* ---------- Action icons (owner 2026-12-18: "do ludo"; closes the C13 gap "78 actions still lettered") ----------
   Every action the bar can hold gets a picture instead of a lettered disc:
     - a painting of its own (ACTION_ICON_ART, src/action-icons-art.js, Ludo, ledger in assets/art/ludo/actionicons/v1/);
     - or an item's own backpack icon where the action is about that item (a lute for Musicianship, a lockpick for Lockpicking);
     - the targeting actions share three reticles (red hostile, green friendly, gold anyone) with a small mark for which one.
   Only pictures change: what an action does, its key and its place on the bar stay as they were. */
const ACT_ICON = {
  'act:arm': 'arm', 'act:war': 'war', 'act:interact': 'interact', 'act:ride': 'ride', 'act:meditate': 'meditate', 'act:spell_cancel': 'spell_cancel',
  'act:callpet': 'callpet', 'act:freepet': 'freepet',
  'act:pet_attack': 'pet_attack', 'act:pet_guard': 'pet_guard', 'act:pet_follow': 'pet_follow', 'act:pet_stay': 'pet_stay', 'act:pet_stop': 'pet_stop',
  'act:pet_dismiss': 'pet_dismiss', 'act:pet_pack': 'pet_pack',
  'ui:character': 'character', 'ui:bag': 'bag', 'ui:skills': 'skills', 'ui:menu': 'menu', 'ui:abilities': 'abilities', 'ui:keys': 'keys', 'ui:pets': 'pets',
  'act:anatomy': 'anatomy', 'act:evalint': 'evalint', 'act:hide': 'hide', 'act:stealth': 'stealth', 'act:detect': 'detect', 'act:track': 'track',
  'act:tame': 'tame', 'act:lore': 'lore', 'act:peace': 'peace', 'act:entice': 'entice', 'act:discordance': 'discordance', 'act:provoke': 'provoke',
  'act:snoop': 'snoop', 'act:steal': 'steal', 'act:untrap': 'untrap', 'act:beg': 'beg', 'act:forensic': 'forensic', 'act:spirit': 'spirit',
  'act:armslore': 'armslore', 'act:itemid': 'itemid', 'act:taste': 'taste',
};
const ACT_ICON_ITEM = {
  'act:dig': 'tmap', 'ui:journal': 'journal', 'ui:map': 'map_world', 'ui:spells': 'spellbook', 'ui:help': 'book', 'ui:log': 'blankscroll', 'ui:kit': 'buckler', 'ui:macros': 'blankscroll',
  'act:feed': 'meat', 'act:vet': 'bandage', 'act:herd': 'crook', 'act:play': 'lute', 'act:poison': 'venom', 'act:picklock': 'lockpick',
  'act:trap': 'trapkit', 'act:camp': 'bedroll', 'act:draw': 'blankmap', 'act:scribe': 'scribepen', 'act:gather_forage': 'ginseng',
  'act:firstaid': 'bandage', 'act:bandother': 'bandage',
};
/* [reticle, mark]: ▶ next, ◀ previous, ☺ people (townsfolk and players, QA #690), » anyone, • nearest, ↺ the last one, ! attack it, + party, P pet, T the selection, L last target, S yourself */
const ACT_ICON_TGT = {
  'act:cycle': ['tgt_hostile', '▶'], 'tgt:prevhostile': ['tgt_hostile', '◀'], 'tgt:nearesthostile': ['tgt_hostile', '•'], 'tgt:lasthostile': ['tgt_hostile', '↺'],
  'tgt:attacklast': ['tgt_hostile', '!'], 'tgt:nextfriend': ['tgt_friend', '▶'], 'tgt:prevfriend': ['tgt_friend', '◀'], 'tgt:lastfriend': ['tgt_friend', '↺'],
  'tgt:party': ['tgt_friend', '+'], 'tgt:pet': ['tgt_friend', 'P'], 'tgt:nextcreature': ['tgt_neutral', '▶'], 'tgt:nextperson': ['tgt_friend', '☺▶'], 'tgt:prevperson': ['tgt_friend', '☺◀'], 'tgt:nextany': ['tgt_neutral', '»'], 'tgt:current': ['tgt_neutral', 'T'],
  'tgt:last': ['tgt_neutral', 'L'], 'tgt:self': ['tgt_neutral', 'S'], 'tgt:setlast': ['tgt_neutral', '=L'], 'tgt:prevsel': ['tgt_neutral', '⇄'],
  'tgt:cancel': ['tgt_neutral', '✕'], 'tgt:clear': ['tgt_neutral', '∅'],
};
/* an action id (act:*, ui:*, tgt:*) → { url, badge } or { item } or null */
function actIcon(id) {
  if (!id || typeof ACTION_ICON_ART === 'undefined') return null;
  const t = ACT_ICON_TGT[id]; if (t && ACTION_ICON_ART[t[0]]) return { url: ACTION_ICON_ART[t[0]], badge: t[1] };
  const k = ACT_ICON[id]; if (k && ACTION_ICON_ART[k]) return { url: ACTION_ICON_ART[k] };
  const it = ACT_ICON_ITEM[id]; if (it && SF.ITEMS[it]) return { item: it };
  return null;
}
/* the bar's slot description (src/actionbar.js abInfo, already given names by src/actions-catalog.js): a picture where it had letters */
if (typeof abInfo === 'function') { const base = abInfo; abInfo = function (s) {   // eslint-disable-line no-func-assign
  const o = base.apply(this, arguments); if (!o || !s || s.k !== 'act' || o.url || o.iconItem) return o;
  let id = null; try { const a = typeof actionOfBar === 'function' ? actionOfBar(s) : null; id = a ? a.id : 'act:' + s.id; } catch (_) { id = 'act:' + s.id; }
  const ic = actIcon(id); if (!ic) return o;
  if (ic.url) { o.url = ic.url; if (ic.badge) o.badge = ic.badge; } else o.iconItem = ic.item;
  return o;
}; }
(function actIconCss() {
  const c = document.createElement('style'); c.id = 'acticoncss';
  c.textContent = `.abbd{position:absolute;left:1px;bottom:1px;min-width:13px;height:13px;padding:0 2px;border-radius:7px;background:rgba(12,7,3,.88);border:1px solid #8c6b33;color:#ffe7a0;font:700 9px/12px system-ui,sans-serif;text-align:center;pointer-events:none}`;
  document.head.appendChild(c);
})();
if (window.__SF) Object.assign(window.__SF, { actIcon, ACTION_ICON_ART, ACT_ICON, ACT_ICON_ITEM, ACT_ICON_TGT, abInfoIcons: abInfo });   // tests/keys-smoke/icons.py, tools/controls/action_coverage.py
