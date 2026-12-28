/* ---------- classic targeting and precast with Last Target (controls programme stages C8 + C9, docs/design/CONTROLS_PROGRAMME.md;
   owner brief 2026-12-17 §9–10; audit docs/audits/CONTROLS-ACTION-BAR-2026-12-17.md §6) ----------
   Every command here is an action id 'tgt:<what>' run through src/keys.js inputRun (a key, a controller button, a hotbar slot and
   the HUD all end in tgtRun). Rules:
   - Separate state: the selection (P.sel), the previous selection, the armed swing target (P.armT, see src/game.js attackTick),
     the last committed target and the last hostile and last friendly ones. Only a deliberate action that was accepted (a spell
     released at someone, an attack armed, a bandage begun, a skill cursor answered) or Set Last Target writes the history; cycling,
     hovering, clicking, ground spells and anything done to yourself never do, so healing yourself keeps your hostile history.
   - Cycling only moves the selection: it never arms, swings, releases a held spell or changes the last target. A swing that was
     armed keeps its own target while you cycle (P.armT).
   - Identity is the entity object itself, checked against the live world (offline `ents`; online ONW.remotes by nid): a removed,
     reconnected or re-used id is a different object and fails, so a stale record never points at a newcomer. Hidden and invisible
     actors are never listed, and a Last Target that went out of sight says only that it cannot be seen.
   - Precast: Last Target / Target Current / Target Self hand a held spell (or a skill cursor) to that entity through the game's own
     release path (offline releaseHeld, online owRelease: range, sight, spell kind, Greenhand and PvP law with its second press on an
     innocent). An invalid target says why and keeps the spell held: no fallback to the selection, yourself or the nearest one.
     Pressing these never starts a cast; a spell still being prepared is not queued. Ground, field, chest and rune spells keep
     their own cursor. The hold (SF.MAGERY.HOLD), timers and recovery are unchanged.
   Online the page keeps only the selection and the history; every action still asks the server, which decides. */
const TG = { prev: null, last: null, lastHostile: null, lastFriend: null, cyc: null, confirm: null, shown: '', asked: [] };   // asked: the last 20 releases these commands requested { e, how, ok } (tests, support)
const TGT_RANGE = 16, TGT_BURST = 2000;   // metres a target may be listed at (the old Next target's reach); ms a cycle keeps its order
const TGT_DEFS = [
  ['tgt:prevhostile', 'Previous hostile', 'shift+q'], ['tgt:nearesthostile', 'Nearest hostile', null],
  ['tgt:nextfriend', 'Next friendly', null], ['tgt:prevfriend', 'Previous friendly', null], ['tgt:nextcreature', 'Next creature (any)', null],
  ['tgt:nextperson', 'Next person (townsfolk and players)', 'shift+e'], ['tgt:prevperson', 'Previous person', null], ['tgt:nextany', 'Next anyone (people and creatures)', null],
  ['tgt:party', 'Next party member or companion', null], ['tgt:pet', 'Next pet of yours', null],
  ['tgt:current', 'Target current (release on the selection)', 't'], ['tgt:last', 'Last target (release on it, or select it)', 'g'],
  ['tgt:self', 'Target self (release on yourself, or select yourself)', 'shift+g'], ['tgt:setlast', 'Set last target to the selection', null],
  ['tgt:lasthostile', 'Select last hostile', null], ['tgt:lastfriend', 'Select last friendly', null], ['tgt:prevsel', 'Previous selection (swap)', null],
  ['tgt:attacklast', 'Attack last hostile', null], ['tgt:cancel', 'Cancel target (one step)', null], ['tgt:clear', 'Clear selection', null]];
function tgtDefs() { return TGT_DEFS.map(d => [d[0], d[1], d[2], 'Targeting']); }   // src/keys.js kbDefs lists these
const tgtOnline = () => typeof ONW !== 'undefined' && !!ONW;
const tgtScope = () => (tgtOnline() ? 'on:' + (ONW.charId || '') : 'off:') + ':' + (P ? String(P.charId || P.name || '') : '');
const tgtName = e => !e ? 'nothing' : e === P ? 'yourself' : String(e.name || (typeof MON !== 'undefined' && MON[e.type] && MON[e.type].n) || 'it').split(',')[0];
function tgtRec(e) { return e && (e === P || e.kind) ? { e, scope: tgtScope() } : null; }
/* is this entity still the same live one in the world now? (never trusts a stored position or id alone) */
function tgtExists(e) {
  if (!e) return false; if (e === P) return !!P;
  if (e.gone || e.dead) return false;
  if (tgtOnline()) return !!(e.nid && ONW.remotes && ONW.remotes.get(e.nid) === e);
  return ents.includes(e);
}
const tgtHidden = e => !!e && e !== P && !!(e.hidden || e.hid || (e.mg && e.mg.invis > GT && e !== P) || e.invis);
function tgtLive(r) { return !!r && r.scope === tgtScope() && tgtExists(r.e); }
const tgtUp = e => e === P ? !P.ghost : tgtOnline() ? (e.hp === undefined || e.hp > 0) && !e.ghost : (typeof fighterAlive === 'function' && fighterAlive(e)) || (typeof isLiving === 'function' && isLiving(e));
/* how an entity stands to you: 'hostile', 'friend', 'neutral', or null (not a target: remains, resources, ships, the dead) */
function tgtClass(e) {
  if (!e || e === P || !e.kind || e.kind === 'corpse' || e.kind === 'node' || e.kind === 'ship') return null;
  if (tgtOnline()) {
    if (e.kind === 'pet') return e.foreign ? 'neutral' : 'friend';
    if (e.kind === 'mon') return e.ownedBy ? 'neutral' : 'hostile';   // someone's pet is never "hostile" by default (the law decides when you strike it)
    if (e.kind === 'remote') {
      if (e.ghost) return null;
      const party = typeof owPartyMember === 'function' && ONW.party && ONW.party.members && ONW.party.members.some(m => m.nid === e.nid);
      const st = typeof owGuildStanding === 'function' ? owGuildStanding(e) : null;
      if (party || st === 'guild' || st === 'ally') return 'friend';
      if (e.gh) return 'neutral';   // a Greenhand neither harms nor is harmed
      if (st === 'enemy') return 'hostile';
      const n = e.noto || 'innocent'; return n === 'criminal' || n === 'murderer' ? 'hostile' : 'neutral';   // never every stranger
    }
    if (e.kind === 'npc') { const n = e.noto || 'innocent'; return e.fights && (n === 'criminal' || n === 'murderer') ? 'hostile' : 'neutral'; }
    return null;
  }
  if (e.kind === 'pet' || (e.kind === 'ally' && !e.ghost)) return 'friend';
  if (e.kind === 'mon') return 'hostile';
  if (e.kind === 'npc') {
    if (typeof npcUp === 'function' && !npcUp(e)) return 'neutral';
    const n = typeof notoOf === 'function' ? notoOf(e) : null; if (n === 'criminal' || n === 'murderer') return 'hostile';
    return e.target === P ? 'hostile' : 'neutral';   // someone fighting you may be fought back
  }
  return null;
}
/* may this entity be listed now: alive, in the world, seen, within reach and in sight */
function tgtVisible(e) {
  if (!tgtExists(e) || e === P || tgtHidden(e) || !tgtUp(e)) return false;
  if (dist(e, P) > TGT_RANGE) return false;
  return !(typeof los === 'function') || los(P, e);
}
const TGT_FILTER = {
  hostile: e => tgtClass(e) === 'hostile',
  friend: e => tgtClass(e) === 'friend',
  creature: e => e.kind === 'mon' || e.kind === 'pet',
  party: e => tgtOnline() ? e.kind === 'remote' && !!(ONW.party && ONW.party.members && ONW.party.members.some(m => m.nid === e.nid)) : e.kind === 'ally',
  pet: e => e.kind === 'pet' && !e.foreign,
  /* QA-16 (PR #690): Q is Next hostile, so a town's people were never reachable by cycling. People: townsfolk, guards, merchants,
     adventurers, your hireling and (online) other players; anyone: every one of those and every creature */
  person: e => e.kind === 'npc' || e.kind === 'ally' || e.kind === 'remote' || !!(e.adv || e.advOn),
  any: e => tgtClass(e) !== null,
};
const tgtKey = e => tgtOnline() ? 'n' + e.nid : 'o' + e.id;
function tgtCandidates(kind) {   // nearest first, ties by identity: a stable order
  const f = TGT_FILTER[kind], pool = tgtOnline() ? [...ONW.remotes.values()] : ents, out = [];
  for (const e of pool) if (f(e) && tgtVisible(e)) out.push(e);
  return out.sort((a, b) => (dist(a, P) - dist(b, P)) || (tgtKey(a) < tgtKey(b) ? -1 : 1));
}
/* the list one press of a cycle walks: inside a burst the order stays (so a target that moves never makes you skip or repeat
   someone); after it, it is the nearest first again */
function tgtList(kind) {
  const now = performance.now(), c = TG.cyc, fresh = tgtCandidates(kind);
  let L = fresh;
  if (c && c.kind === kind && c.scope === tgtScope() && now - c.t < TGT_BURST) { const kept = c.list.filter(e => fresh.includes(e)); L = kept.concat(fresh.filter(e => !kept.includes(e))); }
  TG.cyc = { kind, list: L, t: now, scope: tgtScope() }; return L;
}
/* move the selection only (never the swing, a held spell or the last target) */
function tgtSelect(e) {
  if (!e || P.sel === e) { if (e && e !== P) e.nameUntil = GT + 3; return; }
  if (P.armed && !P.armT && P.sel && P.sel !== P) P.armT = P.sel;   // the swing stays on whom you armed it
  if (P.sel && (P.sel === P || P.sel.kind && P.sel.kind !== 'node')) TG.prev = tgtRec(P.sel);
  P.sel = e; if (e !== P) e.nameUntil = GT + 3;
}
const TGT_NONE = { person: 'No one in sight.', any: 'No one and nothing in sight.', hostile: 'No hostile in sight.', friend: 'No friend in sight.', creature: 'No creature in sight.', party: 'No party member or companion in sight.', pet: 'No pet of yours in sight.' };
function tgtCycle(kind, step) {
  const L = tgtList(kind);
  if (!L.length) { const k = kind === 'hostile' && typeof kbKeyOf === 'function' && kbKeyOf('tgt:nextperson', 'shift+e'), people = k && tgtCandidates('person').length;   // QA-16: say where the people are
    return log(TGT_NONE[kind] + (people ? ' ' + (typeof kbLabel === 'function' ? kbLabel(k) : k) + ' picks the people near you.' : ''), '#b6a68a'); }
  const i = L.indexOf(P.sel); tgtSelect(step === 0 ? L[0] : i < 0 ? (step > 0 ? tgtFirst(kind, L) : L[L.length - 1]) : L[(i + step + L.length) % L.length]);
}
/* Next hostile with nobody hostile chosen yet: the errand's own practice foe in the list before a hare that stands closer, as the first press of Attack
   does it (game.js errandFoe; QA356-07). What means you harm and is nearer keeps its place, and every later press walks the list as always */
function tgtFirst(kind, L) {
  const d = kind === 'hostile' && typeof drillAbout === 'function' ? drillAbout() : null, f = d && (L.includes(d) ? d : L.find(e => e.kind === 'mon' && e.name === d.name));
  return f && !['hostile', 'territorial'].includes(((typeof ecoP === 'function' && ecoP(L[0].type)) || {}).temper) ? f : L[0];
}
/* the history: written only by an accepted deliberate action on someone else (never yourself) or Set Last Target */
function tgtCommit(e, hostile) {
  if (!e || e === P || !e.kind || e.kind === 'node' || e.kind === 'corpse') return;
  const r = tgtRec(e); TG.last = r;
  if (hostile === true) TG.lastHostile = r; else if (hostile === false) TG.lastFriend = r;
}
function tgtIsLast(e) { return !!(e && TG.last && TG.last.e === e && e !== P && tgtLive(TG.last)); }   // src/game.js drawEnt marks it
/* what a Last / Current / Self press would act on: a held spell, or a skill waiting for its target (offline PICKT) */
function tgtPending() {
  if (P.held) return { kind: 'spell', sp: P.held.sp };
  if (!tgtOnline() && typeof PICKT !== 'undefined' && PICKT && GT <= PICKT.until) return { kind: 'cursor' };
  return null;
}
const TGT_POINT = new Set(['ground', 'adjacent', 'container', 'object', 'field', 'rune']);
const tgtHeldMsg = m => { log(m + ' The spell is still held.', '#ffb070'); return false; };
/* hand the pending action to e (how: 'last' | 'current' | 'self'). Never picks anyone else. */
function tgtApply(pend, e, how) {
  if (pend.kind === 'cursor') {
    if (!e) return log('Select a target first. ' + PICKT.prompt, '#ffb070');
    if (e !== P && (!tgtExists(e) || tgtHidden(e))) return log((how === 'last' ? 'Your last target' : 'That target') + ' is not here. ' + PICKT.prompt, '#ffb070');
    if (!PICKT.ok(e)) return log('That is not a valid target. ' + PICKT.prompt, '#ffb070');
    const f = PICKT.fn; PICKT = null; f(e); return true;   // the selection stays where it is (B stays selected)
  }
  const sp = pend.sp;
  if (TGT_POINT.has(sp.tgt)) return tgtHeldMsg(`${sp.n} needs ${typeof TGT_TEXT !== 'undefined' && TGT_TEXT[sp.tgt] || 'its own target'}: tap it.`);
  if (!e) return tgtHeldMsg(how === 'last' ? 'You have no last target.' : 'Select a target first.');
  if (e === P) {
    if (how !== 'self') return tgtHeldMsg('That is you.');
    if (sp.hostile) return tgtHeldMsg(`You will not cast ${sp.n} on yourself.`);
    if (sp.tgt === 'ghost' || sp.tgt === 'summon') return tgtHeldMsg(`${sp.n} cannot be cast on yourself.`);
  } else {
    if (sp.tgt === 'self') return tgtHeldMsg(`${sp.n} works only on yourself.`);
    if (!tgtExists(e)) return tgtHeldMsg(`${how === 'last' ? 'Your last target' : cap1(tgtName(e))} is no longer here.`);
    if (tgtHidden(e)) return tgtHeldMsg(`You cannot see ${how === 'last' ? 'your last target' : tgtName(e)}.`);
    if (sp.tgt !== 'ghost' && !tgtUp(e)) return tgtHeldMsg(`${cap1(tgtName(e))} is dead.`);
  }
  const ask = ok => { TG.asked.push({ e, how, ok: !!ok }); if (TG.asked.length > 20) TG.asked.shift(); return ok; };
  if (tgtOnline()) return ask(owRelease(e));   // range, Greenhand, the PvP law (an innocent asks twice): the server decides the rest
  if (e !== P && sp.hostile && e.kind === 'npc' && typeof notoOf === 'function' && notoOf(e) === 'innocent' && !(typeof LAW !== 'undefined' && LAW.rights(aidOf(P), aidOf(e), GT))) {
    if (!(TG.confirm && TG.confirm.e === e && TG.confirm.sp === sp && GT < TG.confirm.until)) { TG.confirm = { e, sp, until: GT + 4 }; return tgtHeldMsg(`Casting ${sp.n} on ${tgtName(e)} is a crime: you will be a criminal. Press again to do it.`); }
    TG.confirm = null;
  }
  return ask(releaseHeld(e));   // range, sight and the spell's own target rules, as a tap on the world
}
function tgtWhich(r, none) {
  if (!r) { log(none, '#b6a68a'); return null; }
  if (!tgtLive(r)) { log(cap1(tgtName(r.e)) + ' is no longer here.', '#b6a68a'); return null; }
  if (tgtHidden(r.e)) { log('You cannot see ' + tgtName(r.e) + '.', '#b6a68a'); return null; }
  return r.e;
}
function tgtAttack(e) {   // Attack Last Hostile: the ordinary attack, with its checks (an innocent asks twice)
  if (P.armed && (P.armT || P.sel) === e) return;
  P.sel = e;
  if (!tgtOnline()) return armOn(e);
  if (!ONW.combat) return log('Attack is not available online yet.', '#ffb070');
  const was = P.armed; P.armed = false; owToggleArm(); if (!P.armed) P.armed = was;
}
function tgtCancel() {   // one layer per press; the history is never touched
  if (!tgtOnline() && typeof PICKT !== 'undefined' && PICKT) { PICKT = null; return log('Targeting cancelled.'); }
  if (typeof AIM !== 'undefined' && AIM && !(P.held || P.prep)) { AIM = null; return log('Targeting cancelled.'); }
  if (P.prep || P.held) return cancelCast();
  if (P.task) { if (tgtOnline()) owCancel(); else ACT.cancel(); return; }   // B on a controller stops the work under way, as Escape does
  if (P.armed) { if (tgtOnline()) { if (ONW.combat) owToggleArm(); } else toggleArm(); return; }
  if (P.sel) { P.sel = null; }
}
function tgtRun(what) {
  if (!P || P.ghost && !['cancel', 'clear'].includes(what)) return;
  const pend = tgtPending();
  switch (what) {
    case 'nexthostile': return tgtCycle('hostile', 1);
    case 'prevhostile': return tgtCycle('hostile', -1);
    case 'nearesthostile': return tgtCycle('hostile', 0);
    case 'nextfriend': return tgtCycle('friend', 1);
    case 'prevfriend': return tgtCycle('friend', -1);
    case 'nextcreature': return tgtCycle('creature', 1);
    case 'nextperson': return tgtCycle('person', 1);
    case 'prevperson': return tgtCycle('person', -1);
    case 'nextany': return tgtCycle('any', 1);
    case 'party': return tgtCycle('party', 1);
    case 'pet': return tgtCycle('pet', 1);
    case 'current': {
      if (P.prep && !P.held) return log('You are still preparing ' + P.prep.sp.n + '.', '#b6a68a');
      const s = P.sel && P.sel.kind !== 'node' ? P.sel : null;
      if (pend) return tgtApply(pend, s, s === P ? 'self' : 'current');
      if (!P.sel) return log('Nothing is selected.', '#b6a68a');
      if (P.sel !== P) P.sel.nameUntil = GT + 3; return log('Selected: ' + tgtName(P.sel) + '.', '#9fd0ff');
    }
    case 'last': {
      if (P.prep && !P.held) return log('You are still preparing ' + P.prep.sp.n + '.', '#b6a68a');
      if (pend) return tgtApply(pend, TG.last ? (TG.last.scope === tgtScope() ? TG.last.e : null) : null, 'last');
      const e = tgtWhich(TG.last, 'You have no last target.'); if (e) tgtSelect(e); return;
    }
    case 'self': {
      if (P.prep && !P.held) return log('You are still preparing ' + P.prep.sp.n + '.', '#b6a68a');
      if (pend) return tgtApply(pend, P, 'self');
      return tgtSelect(P);
    }
    case 'setlast': {
      const e = P.sel; if (!e || e === P || !tgtClass(e) && e.kind !== 'npc') return log('Select someone else first.', '#b6a68a');
      tgtCommit(e, tgtClass(e) === 'hostile' ? true : tgtClass(e) === 'friend' ? false : null); return log('Last target: ' + tgtName(e) + '.', '#9fd0ff');
    }
    case 'lasthostile': { const e = tgtWhich(TG.lastHostile, 'You have no last hostile target.'); if (e) tgtSelect(e); return; }
    case 'lastfriend': { const e = tgtWhich(TG.lastFriend, 'You have no last friendly target.'); if (e) tgtSelect(e); return; }
    case 'prevsel': { const e = tgtWhich(TG.prev, 'There is no previous selection.'); if (e) tgtSelect(e); return; }
    case 'attacklast': { const e = tgtWhich(TG.lastHostile, 'You have no last hostile target.'); if (e) tgtAttack(e); return; }
    case 'cancel': return tgtCancel();
    case 'clear': { if (P.sel && P.armed && !P.armT) P.armT = P.sel; P.sel = null; return; }
  }
}
/* ---------- the history is written where the game accepts a deliberate action (wrapping its own functions, offline and online) ---------- */
{
  if (typeof releaseHeld === 'function') { const base = releaseHeld; releaseHeld = function (t) { const sp = P.held && P.held.sp, ok = base.apply(this, arguments); if (ok && sp && t && t !== P && t.kind) tgtCommit(t, !!sp.hostile); return ok; }; }
  if (typeof armOn === 'function') { const base = armOn; armOn = function (t) { const ok = base.apply(this, arguments); if (ok) tgtCommit(t, true); return ok; }; }
  if (typeof firstAid === 'function') { const base = firstAid; firstAid = function (e) { const was = P.bandage && P.bandage.id, r = base.apply(this, arguments); if (e && e !== P && P.bandage && P.bandage.id !== was && P.bandage.e === e) tgtCommit(e, false); return r; }; }
  if (typeof pickTarget === 'function') { const base = pickTarget; pickTarget = function (prompt, ok, fn, useSel) { return base.call(this, prompt, ok, e => { tgtCommit(e, null); return fn(e); }, useSel); }; }
  if (typeof owSend === 'function') { const base = owSend; owSend = function (type, p) {   // online: the command the page sends is the deliberate act; the server still decides
    const ok = base.apply(this, arguments);
    try { if (ok && p && ONW) {
      if (type === 'target' && p.nid) tgtCommit(ONW.remotes.get(p.nid), true);
      else if (type === 'cast' && p.op === 'release' && p.nid && p.nid !== ONW.nid) tgtCommit(ONW.remotes.get(p.nid), P.held ? !!P.held.sp.hostile : null);
      else if (type === 'item' && p.op === 'use' && p.on && p.on !== ONW.nid) tgtCommit(ONW.remotes.get(p.on), false);
    } } catch (_) { }
    return ok;
  }; }
  ACT.cycle = () => tgtRun('nexthostile');   // the HUD's Target button: Next hostile, the same as Q
}
/* ---------- the prepared-spell indicator: spell, time left, the selection and the last target, and the keys that release it ---------- */
function tgtIndicator() {
  if (!P) return; let el = document.getElementById('tgtcast');
  const pend = P.ghost ? null : P.held ? 'spell' : P.prep ? 'prep' : (!tgtOnline() && typeof PICKT !== 'undefined' && PICKT && GT <= PICKT.until) ? 'cursor' : null;
  const bare = !pend || (pend !== 'cursor' && !!document.querySelector('#abar.tch'));   // a phone: the spell and its seconds stand under your feet and Last, Target and Self are buttons; this box only covered the action bar
  if (bare) { if (el && !el.hidden) { el.hidden = true; TG.shown = ''; } return; }
  if (!el) { el = document.createElement('div'); el.id = 'tgtcast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'off');
    el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);z-index:30;pointer-events:none;max-width:min(92vw,460px);padding:5px 12px;border:1px solid #8a6a3a;border-radius:6px;background:linear-gradient(#2a1d12ee,#1a120bee);box-shadow:0 2px 8px #0008,inset 0 1px 0 #c9a46a33;color:#f0e0c0;font:12px/1.35 Georgia,serif;text-align:center;text-shadow:0 1px 1px #000';
    document.body.appendChild(el); }
  const k = id => { const pg = typeof plGlyphOf === 'function' ? plGlyphOf(id) : null; if (pg) return pg; const v = typeof kbKeyOf === 'function' ? kbKeyOf(id, (TGT_DEFS.find(d => d[0] === id) || [])[2]) : null; return v && !matchMedia('(pointer:coarse)').matches ? kbLabel(v) : null; };   // no key names on a touch screen; a pad's glyphs still show
  const live = r => r && tgtLive(r) && !tgtHidden(r.e) ? r.e : null, lt = live(TG.last), cur = P.sel && P.sel.kind !== 'node' ? P.sel : null;
  let head;
  if (pend === 'cursor') head = '<b>' + esc(PICKT.prompt) + '</b>';
  else { const x = pend === 'spell' ? P.held : P.prep, left = Math.max(0, (pend === 'spell' ? x.until : x.t1) - GT);
    head = `<b style="color:#ffe08a">${esc(x.sp.n)}</b> ${pend === 'spell' ? 'held' : 'preparing'} <b>${left.toFixed(pend === 'spell' ? 0 : 1)} s</b>`; }
  const keys = [['tgt:current', 'current'], ['tgt:last', 'last'], ['tgt:self', 'self']].map(([id, n]) => k(id) ? `<span style="color:#c9a46a">${esc(k(id))}</span> ${n}` : '').filter(Boolean).join(' · ');
  const h = `${head}<br>Selected: ${esc(cur ? tgtName(cur) : 'none')} · Last: ${esc(lt ? tgtName(lt) : 'none')}${keys && pend !== 'prep' ? '<br>' + keys : ''}`;
  if (h !== TG.shown) { el.innerHTML = h; TG.shown = h; } el.hidden = false;
}
setInterval(() => { try { tgtIndicator(); } catch (_) { } }, 200);
if (window.__SF) Object.assign(window.__SF, { TG, tgtRun, tgtCandidates, tgtClass, tgtCommit, tgtIsLast, tgtDefs, tgtRemotes: () => tgtOnline() ? ONW.remotes : null });
