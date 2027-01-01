<script>
/* Shardfall disguise kits (SBX-6; docs/design/DISGUISE_KITS.md). Pure, renderer-free, network-free.
   Extends the rules module (SF) with SF.DISGUISE. The same file is evaluated by the server (shared/game-rules-adapter.js),
   so offline and online follow one set of rules.

   A tailor sells a disguise kit (SF.ITEMS.disguise_kit) with SF.DISGUISE.USES uses; anyone may buy and use one (no guild:
   owner decision 2026-12-13, stealing is open to everyone). A use gives a borrowed name (one of the kit's ordinary names,
   never your own and never a name already walking the world online) and a changed face (hair colour and style, beard) for
   SF.DISGUISE.DUR seconds; using it again while disguised gives a new face and a fresh time. The last use spends the kit.
   The disguise is the same borrowed face Veiled Identity gives (the character's casting state mg.disguise, marked kit: 1),
   so everything that already reads a borrowed name reads it too: overhead names, speech, the guild tag and the banner badge
   are hidden. What a disguise never changes: notoriety (blue, grey, red show through: a disguise changes your face, not what
   you have done), murder counts, bounties, kill credit, bodies, houses and vendors: all stay the character's own.
   It is refused to a ghost, a Greenhand (the green name stays honest), a criminal (grey, or a red with a live criminal flag:
   you cannot change faces while the watch is after you), a standard bearer, a character in Borrowed Form, a hidden one and
   anyone struck or striking in the last few seconds. The kit's names are kept: no new character may take one.
   It ends when its time is up, when you take it off, at death, when you attack a person (a character or a townsperson, you
   or your pet: the face slips as you strike), when a guard's blow lands, and when you take up a standard. It is not saved. */
(function (root) {
const SF = root.SF; if (!SF || !SF.ITEMS || !SF.CREATION) return;
const CR = SF.CREATION;
const K = { ID: 'disguise_kit', USES: 5, DUR: 1800, PRICE: 240, FIGHT_S: 10 };
SF.ITEMS.disguise_kit = { id: 'disguise_kit', n: 'Disguise kit', kg: 1, cat: 'tool', trade: true, icon: 'sewkit' };
SF.PRICES.disguise_kit = K.PRICE;

/* the kit's borrowed names: ordinary Anniabreen folk, first name and family name (24 × 24); none is a townsperson's,
   an adventurer's or a bard's name (checked against src/ and server/data/ when the lists were made) */
K.FIRST = ['Alwen', 'Bertil', 'Corra', 'Drogo', 'Eluned', 'Fulke', 'Gisla', 'Hamo', 'Ida', 'Joce', 'Lettice', 'Mabyn',
  'Noll', 'Rowena', 'Sabin', 'Theo', 'Yeva', 'Ancel', 'Bettrys', 'Colm', 'Dervla', 'Emmot', 'Ferris', 'Gunnor'];
K.LAST = ['Fernley', 'Applegarth', 'Birchall', 'Cowlam', 'Dimmock', 'Elmhirst', 'Gorsuch', 'Haddow', 'Inchley', 'Jessop', 'Kibble', 'Lomax',
  'Mossop', 'Ormsby', 'Pursglove', 'Rudd', 'Scarth', 'Tunstall', 'Wadlow', 'Bramwell', 'Coldbrook', 'Dunmere', 'Nettlebed', 'Saltmere'];
K.isKitName = n => { const p = typeof n === 'string' ? n.trim().toLowerCase().split(/\s+/) : []; return p.length === 2 && K.FIRST.some(f => f.toLowerCase() === p[0]) && K.LAST.some(f => f.toLowerCase() === p[1]); };
/* the kit's names are kept for disguises: a new character may not take one (so a borrowed name never copies a real one) */
const baseCheck = CR.checkName;
CR.checkName = n => baseCheck(n) || (K.isKitName(CR.cleanName(n)) ? 'That name is kept for disguises. Choose another.' : null);
/* a shopkeeper pays for a kit by the uses left in it (review L1) */
const baseSell = SF.sellPrice;
SF.sellPrice = (it, rate) => it && it.id === K.ID ? Math.max(1, Math.floor(baseSell(it, rate) * K.uses(it) / K.USES)) : baseSell(it, rate);

K.LINES = {
  worn: (name, left) => `You put on a disguise. Others now see you as ${name}.` + (left ? ` (${left} use${left === 1 ? '' : 's'} left in the kit)` : ' The kit is used up.'),
  time: 'Your disguise wears off.',
  off: 'You take off your disguise.',
  attack: 'Your disguise slips as you strike.',
  guard: 'The watch tears off your disguise!',
  standard: 'You cannot bear a standard in disguise.',
  death: 'Your disguise is lost in death.',
  spell: 'The spell takes the place of your disguise.',
  none: 'You are not wearing a disguise.'
};
/* uses left in a kit (a new kit carries none: all of them), read defensively (a saved row may be anything) */
K.uses = kit => !kit || kit.id !== K.ID ? 0 : kit.uses === undefined ? K.USES : Number.isSafeInteger(kit.uses) && kit.uses > 0 ? Math.min(kit.uses, K.USES) : 0;
/* why a character may not put on a face now (null: it may). c: { ghost, greenhand, noto, bearer, form, fighting } */
K.refusal = c => c.ghost ? 'Ghosts cannot disguise themselves.'
  : c.greenhand ? 'A Greenhand goes about under their own name. Renounce the standing first.'
  : c.noto === 'criminal' ? 'You cannot change your face while you are a criminal.'
  : c.bearer ? K.LINES.standard
  : c.form ? 'You cannot disguise a borrowed shape.'
  : c.hidden ? 'You cannot change your face while hidden.'
  : c.fighting ? 'You cannot put on a disguise in the middle of a fight.' : null;
/* a borrowed name: never the real one, never one the world already has (taken(name) true), never one of this character's last few
   (worn: K.LAST_WORN names, kept in its casting state by K.state): whoever remembers the old face by its name must not know the new one */
K.LAST_WORN = 12;
K.pickName = (rng, real, taken, worn) => {
  const low = String(real || '').toLowerCase();
  for (let k = 0; k < 40; k++) {
    const n = K.FIRST[Math.floor(rng() * K.FIRST.length) % K.FIRST.length] + ' ' + K.LAST[Math.floor(rng() * K.LAST.length) % K.LAST.length];
    if (n.toLowerCase() !== low && !(worn && worn.includes(n)) && !(taken && taken(n))) return n;
  }
  return null;
};
/* a changed face: the same body, skin and clothes; another hair colour, a hair style for that body, a beard or none */
K.pickLook = (rng, look) => {
  const L = CR.normalizeLook(look || {}), pick = (a, not) => { const b = a.filter(x => x.id !== not); return (b.length ? b : a)[Math.floor(rng() * (b.length || a.length)) % (b.length || a.length)].id; };
  const out = Object.assign({}, L);
  out.hairColor = pick(CR.HAIR_COLORS, L.hairColor);
  out.hairStyle = pick(CR.hairFor(L.body), L.hairStyle);
  out.facialHairStyle = L.body === 'male' ? pick(CR.FACIAL, L.facialHairStyle) : 'none';
  out.facialHairColor = out.hairColor;
  return CR.normalizeLook(out);
};
/* use the kit: one use spent (the last spends the kit). Returns { ok, reason } or { ok, name, look, dur, left, gone } and the
   caller sets the casting state's disguise to K.state(r, now, g), which also notes the name in g.worn. c as in K.refusal, plus real (the name), look (the appearance),
   taken (a name already in the world), worn (the casting state's g.worn). */
K.wear = (pack, kit, c, rng) => {
  if (!kit || kit.id !== K.ID || !pack || !pack.items.includes(kit)) return { ok: false, reason: 'Your disguise kit is not in your pack.' };
  const no = K.refusal(c); if (no) return { ok: false, reason: no };
  const left = K.uses(kit); if (!left) return { ok: false, reason: 'The kit is used up.' };
  const name = K.pickName(rng, c.real, c.taken, c.worn); if (!name) return { ok: false, reason: 'You cannot think of a name nobody else bears. Try again.' };
  const look = K.pickLook(rng, c.look);
  let gone = false;
  if (left <= 1) { pack.items.splice(pack.items.indexOf(kit), 1); gone = true; } else kit.uses = left - 1;
  pack.ver++;
  return { ok: true, name, look, dur: K.DUR, left: gone ? 0 : left - 1, gone };
};
K.state = (r, now, g) => { if (g) { g.worn = (g.worn || []).concat(r.name).slice(-K.LAST_WORN); } return { name: r.name, until: now + r.dur, look: r.look, kit: 1 }; };
/* is this casting state wearing a kit's disguise (the spell's has no kit mark) */
K.worn = g => !!(g && g.disguise && g.disguise.kit);
/* the face others see: the kit's look while it is worn, else the character's own */
K.shownLook = (g, look) => K.worn(g) && g.disguise.look ? g.disguise.look : look;
SF.DISGUISE = K;

const baseName = SF.itemName;
SF.itemName = it => {
  if (it.id === K.ID) { const u = K.uses(it); return 'Disguise kit (' + u + ' use' + (u === 1 ? '' : 's') + ')'; }
  return baseName(it);
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
