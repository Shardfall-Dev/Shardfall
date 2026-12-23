/* ================= PAPER DOLL v2: the classic doll pose (owner 2026-12-18) =================
   One painted bare body per gender in the doll pose (arms angled out, forearms bent, fists at hip height), and every wearable a
   layer rendered for exactly that pose from its own 3D model (HERO3D), so a weapon sits in the fist and a suit fits the body.
   Art: SF.PAPERDOLL_V2 (src/paperdoll-v2-art.js, tools/art-pipeline/build_paperdoll_v2.py; plan in assets/art/paperdoll-v2/README.md).
   Layers stack back to front in PD2_ORDER, like the classic doll; each takes its item's colour when drawn: the material through
   src/mattint.js (valorite plate is blue), a dyed cloth piece its dye through the layer's cloth mask.
   The base wears only plain underclothes and goes barefoot: a shirt, trousers, a belt or footwear show only when worn (UX-03).
   While SF.PAPERDOLL_V2 has no layers for a body, the v1 painted doll (src/paperdoll.js) draws instead, unchanged. */
const PD2 = { st: 0, L: {}, tint: new Map() };
/* draw order, back to front: the slot (or pseudo-slot) whose layer goes in that place. A ring is under a glove, a bracelet over
   it, a necklace over the clothes and under a gorget. */
const PD2_ORDER = ['cloak_back', 'trousers', 'feet', 'shirt', 'legs', 'arms', 'chest', 'tunic', 'ring', 'hands', 'bracelet', 'robe', 'necklace', 'belt', 'neck', 'head', 'cloak', 'shield', 'weapon'];
/* armour shapes: studded is drawn on the leather shape and ringmail on the chain shape, as the classic doll shared one picture
   between pieces of one cut; the material tint tells them apart */
const PD2_SHAPE = id => /^plate/.test(id) ? 'plate' : /^(chain|ringmail)/.test(id) ? 'chain' : /^(studded|leather)/.test(id) ? 'leather' : /^bone/.test(id) ? 'bone' : /^dragon/.test(id) ? 'dragon' : /^cloth/.test(id) ? 'common' : null;
const pd2Ready = b => !!(SF.PAPERDOLL_V2 && SF.PAPERDOLL_V2.bodies && SF.PAPERDOLL_V2.bodies[b] && Object.keys(SF.PAPERDOLL_V2.bodies[b].layers).length);
function pd2Load(b, done) {
  const S = PD2.L[b] || (PD2.L[b] = { st: 0, wait: [] }); if (S.st === 2) return true;
  if (done) S.wait.push(done); if (S.st === 1) return false; S.st = 1;
  const B = SF.PAPERDOLL_V2.bodies[b], img = (b64, mime) => new Promise(res => { if (!b64) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'data:' + mime + ';base64,' + b64; });
  const bits = (m, w, h) => { if (!m) return null; const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(m, 0, 0); const d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] > 127 ? 1 : 0; return o; };
  const jobs = [img(B.body, 'image/webp').then(im => { S.body = im; }), img(B.skin, 'image/png').then(m => { S.skin = m && bits(m, m.width, m.height); })]; S.T = {};
  for (const [k, e] of Object.entries(B.layers)) jobs.push(Promise.all([img(e.img, 'image/webp'), img(e.metal, 'image/png'), img(e.cloth, 'image/png')]).then(([im, mm, cm]) => {
    if (im) S.T[k] = { x: e.x, y: e.y, w: e.w, h: e.h, im, metal: bits(mm, e.w, e.h), cloth: bits(cm, e.w, e.h) }; }));
  Promise.all(jobs).then(() => { S.st = 2; const w = S.wait; S.wait = []; for (const f of w) try { f(); } catch (_) { } });
  return false;
}
/* the layer keys an outfit draws: [{ k, it }] back to front, plus the names of worn pieces with no layer (listed under the doll) */
function pd2Plan(equip, T) {
  const q = equip || {}, at = {}, missing = [], H = typeof HERO3D !== 'undefined' ? HERO3D : {};
  const put = (slot, k, it) => { (at[slot] = at[slot] || []).push({ k, it }); };
  const piece = (s, it) => { const sh = it && PD2_SHAPE(it.id); return sh ? 'piece_' + sh + '_' + s : null; };
  for (const s of ['legs', 'arms', 'chest', 'hands']) if (q[s]) put(s, piece(s, q[s]), q[s]);
  if (q.feet) {   // footwear only when the feet slot is worn; under armoured leggings a boot or shoe shows as that set's own footwear (the world figure does the same)
    const ls = q.legs && PD2_SHAPE(q.legs.id), setFeet = ls && T['piece_' + ls + '_feet'];
    put('feet', setFeet ? 'piece_' + ls + '_feet' : /^shoes/.test(q.feet.id) ? 'piece_shoes_feet' : 'piece_boots_feet', setFeet ? q.legs : q.feet);
  }
  if (q.shirt) { put('shirt', 'piece_common_chest', q.shirt); put('shirt', 'piece_common_arms', q.shirt); }
  if (q.trousers) put('trousers', 'piece_common_legs', q.trousers);
  if (q.belt) put('belt', 'belt_belt', q.belt);
  if (q.robe) put('robe', 'outfit_robe', q.robe);
  if (q.tunic) put('tunic', 'outfit_tabard', q.tunic);
  if (q.cloak) put('cloak_back', q.cloak.id === 'cape' ? 'cape_cape' : 'outfit_cloak', q.cloak);   // the back cape has its own render (HERO3D.capes); the hooded cloak keeps the old draped one, rendered with the body held out: it hangs behind the figure, drawn under the base
  if (q.neck) put('neck', H.necks && H.necks[q.neck.id] ? 'neck_' + H.necks[q.neck.id] : null, q.neck);
  if (q.head) put('head', H.helmets && H.helmets[q.head.id] ? 'helm_' + H.helmets[q.head.id] : null, q.head);
  const two = q.weapon && EQ.twoHanded(q.weapon);
  if (q.shield && !two) put('shield', H.shields && H.shields[q.shield.id] ? 'shield_' + H.shields[q.shield.id] : null, q.shield);
  if (q.weapon) put('weapon', H.weapons && H.weapons[q.weapon.id] ? 'weapon_' + H.weapons[q.weapon.id][0] : null, q.weapon);   // every weapon, bows too, in the right fist (owner 2026-12-18: a bow held by its wooden grip)
  for (const s of ['ring', 'bracelet', 'necklace']) if (q[s]) put(s, 'jewel_' + s, q[s]);   // the band or chain takes the item's metal; a gem keeps its own colour
  const layers = [], seen = new Set();
  for (const s of PD2_ORDER) for (const o of at[s] || []) {
    if (o.k && T[o.k]) layers.push(s === 'cloak_back' ? Object.assign(o, { under: true }) : o); else if (!seen.has(o.it)) { seen.add(o.it); missing.push(SF.itemName ? SF.itemName(o.it) : o.it.id); }
  }
  return { layers, missing };
}
/* a layer in its item's colour, cached: material through src/mattint.js, a dye on the cloth mask (or the whole layer of a cloth piece) */
function pd2LayerCanvas(L, k, it) {
  const spec = it && typeof matTintSpec === 'function' ? matTintSpec(it) : null, dye = it && typeof it.dye === 'string' && /^#[0-9a-f]{6}$/i.test(it.dye) ? it.dye : null;
  if (!spec && !dye) return L.im;
  const key = k + '|' + (spec ? spec.key : '') + '|' + (dye || ''); let c = PD2.tint.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = L.w; c.height = L.h; const g = c.getContext('2d'); g.drawImage(L.im, 0, 0);
  try {
    const d = g.getImageData(0, 0, L.w, L.h), a = d.data;
    if (spec) matTintPixels(a, spec);
    if (dye) {   // keep the painted shading: each pixel's brightness against the layer's mean, times the dye
      const col = [1, 3, 5].map(i => parseInt(dye.slice(i, i + 2), 16)), lum = i => .299 * a[i] + .587 * a[i + 1] + .114 * a[i + 2], on = p => L.cloth ? L.cloth[p] : !spec, R = capeRare(it), hem = R && R.hem ? capeHem(a, L.w, L.h, 13) : null, edge = hem && [1, 3, 5].map(i => parseInt(R.hem.slice(i, i + 2), 16));   // a named cloak's hem and effect (src/cape.js)
      let t = 0, n = 0; for (let i = 0, p = 0; i < a.length; i += 4, p++) if (a[i + 3] > 128 && on(p)) { t += lum(i); n++; }
      const ref = n ? t / n : 160; for (let i = 0, p = 0; i < a.length; i += 4, p++) if (a[i + 3] && on(p)) { const l = lum(i) / ref; const C = hem && hem[p] ? edge : col; for (let q = 0; q < 3; q++) a[i + q] = Math.min(255, C[q] * l); }
      if (R) capeShow(a, L.w, R, 5);
    }
    g.putImageData(d, 0, 0);
  } catch (_) { return L.im; }
  if (PD2.tint.size > 200) PD2.tint.delete(PD2.tint.keys().next().value); PD2.tint.set(key, c); return c;
}
/* the bare base in the character's own looks: the body's skin in their skin tone, and the creator portrait's painted head (face,
   hair and beard, src/creation-ui.js ccPaperCanvas) scaled onto the doll's head, crown to neck, in place of the base's own head.
   Under a helmet the hair is left off, as on the v1 doll. Null while the creator art decodes (onReady then redraws). */
function pd2Base(b, look, helm, onReady) {
  const S = PD2.L[b], B = SF.PAPERDOLL_V2.bodies[b], F = SF.PAPERDOLL_V2.frame;
  const lk = typeof ccPaperCanvas === 'function' && B.head && B.ccHead ? (helm ? Object.assign({}, look, { hairStyle: 'bald' }) : look) : null;
  const key = b + '|' + (lk ? SF.CREATION.lookKey(lk) : look.skinTone); let c = PD2.tint.get('base|' + key); if (c) return c;
  const cc = lk ? ccPaperCanvas(lk, onReady) : null; if (lk && !cc) return null;
  c = document.createElement('canvas'); c.width = F[0]; c.height = F[1]; const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(S.body, 0, 0, F[0], F[1]);
  try {
    const d = g.getImageData(0, 0, F[0], F[1]), a = d.data;
    if (S.skin && B.skinMean && typeof CR !== 'undefined') {   // the skin tone, keeping the painting's light: each pixel's brightness against the body's mean skin
      const sk = ccHex((CR.SKIN_ID[look.skinTone] || CR.SKIN[1]).hex), lum = (r, g2, b2) => .299 * r + .587 * g2 + .114 * b2, sl = lum(...B.skinMean);
      const knee = v => v > 200 ? Math.min(255, 200 + (v - 200) * .4) : v;   // a soft shoulder on the highlights, so a pale tone keeps its shading instead of burning to white
      for (let i = 0, p = 0; i < a.length; i += 4, p++) if (S.skin[p] && a[i + 3]) { const k = lum(a[i], a[i + 1], a[i + 2]) / sl; for (let q = 0; q < 3; q++) a[i + q] = knee(sk[q] * k); }
    }
    if (cc) {   // the base's own head goes (down to a third of the way above its neck): the creator's head covers it
      const [top, neck] = B.head, cut = Math.round(neck - (neck - top) * .35);
      for (let y = 0; y < cut; y++) for (let x = 0; x < F[0]; x++) a[(y * F[0] + x) * 4 + 3] = 0;
    }
    g.putImageData(d, 0, 0);
  } catch (_) { }
  if (cc) {   // the creator's head, rows above its neck plus a short soft neck; long hair and a beard below that come with their own pixels
    const [t2, n2, x2] = B.head, [t1, n1, x1] = B.ccHead, s = (n2 - t2) / (n1 - t1), W = cc.width, H = cc.height, end = Math.min(H, Math.round(n1 + 14));
    const CB = typeof CCA !== 'undefined' && CCA.B[b], hair = CB && !helm && CB.hair[lk.hairStyle], beard = CB && b === 'm' && CB.beard[lk.facialHairStyle];
    const h = document.createElement('canvas'); h.width = W; h.height = end; const hg = h.getContext('2d'); hg.drawImage(cc, 0, 0);
    try {
      const d = hg.getImageData(0, 0, W, end), a = d.data, fade = n1 + 4;
      for (let y = 0; y < end; y++) { const k = y <= fade ? 1 : Math.max(0, 1 - (y - fade) / (end - fade)); if (k >= 1) continue;
        for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, hk = Math.max(hair ? hair[i + 3] : 0, beard ? beard[i + 3] : 0) / 255; a[i + 3] = a[i + 3] * Math.max(k, hk); } }
      hg.putImageData(d, 0, 0);
    } catch (_) { }
    g.drawImage(h, x2 - x1 * s, t2 - t1 * s, W * s, end * s);
  }
  if (PD2.tint.size > 200) PD2.tint.delete(PD2.tint.keys().next().value); PD2.tint.set('base|' + key, c); return c;
}
/* ch = { look, equip, ghost } → { canvas (the v2 frame, 600 × 840), missing, hits } or null while the art decodes */
function pd2Compose(ch, onReady) {
  const look = SF.CREATION.normalizeLook(ch.look || {}), b = look.body === 'female' ? 'f' : 'm';
  if (!pd2Load(b, onReady)) return null;
  const S = PD2.L[b], F = SF.PAPERDOLL_V2.frame, plan = pd2Plan(ch.equip, S.T);
  const c = document.createElement('canvas'); c.width = F[0]; c.height = F[1]; const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const helm = !!(ch.equip && ch.equip.head && typeof HERO3D !== 'undefined' && HERO3D.helmets && HERO3D.helmets[ch.equip.head.id]);
  const base = S.body ? pd2Base(b, look, helm, onReady) : null; if (S.body && !base) return null;
  const L0 = ch.look, own = h => !(typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h));
  const cl = o => !o.it || !L0 || !SF.GEAR || !own(o.it.dye) ? o.it   // a player's undyed cloak and shirt in the creator's colours, as the world figure draws them (h3Whole, h3ClothTint); NPC looks carry their own hexes and keep theirs
    : (o.it.id === 'cloak' || o.it.id === 'cape') && !L0.cloakHex ? Object.assign({}, o.it, { dye: SF.GEAR.cloakHex(L0) }) : o.it.id === 'shirt' && !L0.clothHex ? Object.assign({}, o.it, { dye: SF.GEAR.clothHex(L0) }) : o.it;
  const hits = [], draw = o => { const L = S.T[o.k], lc = pd2LayerCanvas(L, o.k, cl(o)); g.drawImage(lc, L.x, L.y); if (o.it) hits.push({ it: o.it, cv: lc, x: L.x, y: L.y }); };
  for (const o of plan.layers) if (o.under) draw(o);   // behind the body (a cloak)
  if (base) g.drawImage(base, 0, 0);
  for (const o of plan.layers) if (!o.under) draw(o);
  if (ch.ghost) { const d = g.getImageData(0, 0, F[0], F[1]), a = d.data; for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const l = (a[i] + a[i + 1] + a[i + 2]) / 3; a[i] = l * .7 + 40; a[i + 1] = l * .8 + 55; a[i + 2] = l + 80; a[i + 3] *= .7; } g.putImageData(d, 0, 0); }
  return { canvas: c, missing: plan.missing, hits, frame: F };
}
/* v2 where its art exists for the body, else v1. The hover/tap lookup (pdHitAt) reads the frame the doll was drawn in. */
const pdComposeV1 = pdCompose;
pdCompose = function (ch, onReady) {
  const look = ch && ch.look || {}, b = look.body === 'female' ? 'f' : 'm';
  return !ch.royal && pd2Ready(b) ? pd2Compose(ch, onReady) : pdComposeV1(ch, onReady);
};
SF.__PD2 = { plan: pd2Plan, order: PD2_ORDER, shape: PD2_SHAPE };   // tests
