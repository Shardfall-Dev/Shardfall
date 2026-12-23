/* ================= CORPSES: the body itself on the ground, with a pool of blood (owner, 2026-12-19) =================
   Every dead person lies where they fell as the last frame of their own Death animation on the hero3d sheets, in the armour, hair and colours they
   died in (the frozen look on the corpse, e.gear), facing the way they fell. Every body, person or creature, lies in a pool: six Blender pools
   (src/blood-art.js, tools/art-pipeline/blender/blood_decals.py) that spreads for a second and a half after the fall. Options > Reduced gore
   draws the same pools as dark water. Creatures keep their own Death sheet's last frame (drawBestiaryCorpse in src/game.js). Visual only:
   loot, the 90 s rights, decay and the gold glint are unchanged. Online, a person's body has no recorded look yet, so it lies in a plain
   outfit (your own body in your own look); carrying the owner's look in the ground row is a server follow-up. */
const CORPSE_ART = { img: null };
function bloodImg() {
  if (CORPSE_ART.img) return CORPSE_ART.img.complete && CORPSE_ART.img.naturalWidth ? CORPSE_ART.img : null;
  const im = CORPSE_ART.img = new Image(); im.src = BLOOD_ART.src; return null;
}
/* the pool under a body: the variant follows where it fell, the size the body's size */
function drawBlood(g, e, x, y) {
  const B = typeof BLOOD_ART !== 'undefined' ? BLOOD_ART : null, im = B && bloodImg(); if (!im) return;
  const reduced = typeof SETTINGS !== 'undefined' && SETTINGS.gore === 'reduced', d = e.mon && typeof MON !== 'undefined' && MON[e.mon] ? MON[e.mon] : null;
  const v = Math.abs(Math.floor(e.x * 7.3 + e.y * 13.1 + (e.nid || 0) * 3)) % B.n, size = d ? Math.max(.5, Math.min(2.4, (d.size || 1) * .85)) : 1;
  const age = GT - (e.t0 || -9), grow = Math.min(1, .25 + Math.max(0, age) / 1.5 * .75), left = (e.expires || GT + 99) - GT;
  const w = Math.round(B.cell[0] * size * grow), h = Math.round(B.cell[1] * size * grow);
  g.save(); g.imageSmoothingEnabled = true; g.globalAlpha = (reduced ? .85 : .92) * (left < 20 ? Math.max(.25, left / 20) : 1);
  g.drawImage(im, v * B.cell[0], (reduced ? 1 : 0) * B.cell[1], B.cell[0], B.cell[1], Math.round(x - w / 2), Math.round(y - h / 2 + 2), w, h); g.restore();
}
/* a person's body: the Death clip's last frame (the fall plays out in the first .8 s) on the figure they died as */
function drawHeroCorpse(g, e, x, y) {
  if (typeof HERO3D === 'undefined' || typeof H3 === 'undefined' || H3.off || !HERO3D.clips || !HERO3D.clips.Death) return false;
  const n = HERO3D.clips.Death.n, age = GT - (e.t0 || -9), fr = age < 0 ? n - 1 : Math.min(n - 1, Math.floor(age / .8 * n));
  if (corpseIsScout(e)) {   // a human foe wears the wardrobe, not items: the very figure they fought as (src/npc3d.js n3Figure), by the actor id they had
    const a = e._was || (e._was = { kind: 'mon', type: e.mon, name: MON[e.mon].n, actorId: e.fell || 'mon:' + e.mon + ':' + (e.nid || e.rkey || e.id || 0), x: e.x, y: e.y, hp: 0, max: 1 }), F = n3Figure(a); if (!F) return false;
    g.imageSmoothingEnabled = false; return !!drawFigure3D(g, { look: F.look, equip: Object.assign({}, F.equip, { weapon: null }) }, 'Death', fr, e.sect || 0, x, y);
  }
  const s = e.gear || null, equip = {};
  let look = s && s.look ? s.look : e.mine && P && P.look ? P.look : { body: s && s.body === 'female' ? 'female' : 'male' };
  if (s && s.slots) for (const k in s.slots) { const p = s.slots[k]; if (p && p.id) { const m = p.mats || {}; equip[k] = { id: p.id, material: m.metal || m.hide || m.wood || undefined, uid: p.uid }; } }
  g.imageSmoothingEnabled = false; return !!drawFigure3D(g, { look, equip }, 'Death', fr, e.sect || 0, x, y);
}
/* a person's body for drawCorpse: a frozen look (offline), or an online body with no pile and no chest */
const corpseIsScout = e => !!(e.mon && typeof MON !== 'undefined' && MON[e.mon] && MON[e.mon].scout);   // a human foe: bandits, footpads, smugglers, the Tithe
const corpseIsPerson = e => corpseIsScout(e) ? !e.pile && !e.chestKey : !e.mon && !e.pile && !e.chestKey && (e.gear || e.online || e.mine || e.npcBody || e.advBody || e.allyBody);
function corpseGlint(g, e, x, y) { if (e.cont && (e.cont.items.length || e.full) && !e.mine) { const tw = (Math.sin(GT * 5 + e.x) + 1) / 2; g.fillStyle = `rgba(255,224,120,${.4 + .6 * tw})`; g.fillRect(Math.round(x + 9), Math.round(y - 12), 2, 2); } }
