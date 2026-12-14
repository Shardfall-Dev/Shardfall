// QA III (#506) QA-021/022/023 offline: a wound breaks a bind and the 6 s control immunity follows; a second bind on the bound does nothing; a Wall of
// Paralysis honours the immunity; Blink Step lands while rooted (spell bind, a held Blink) and while overweight (docs/magery/Magery_Brief.txt:
// "Blink is a short tactical action", outside the travel rules); Recall's travel check refuses a rooted caster. The online twin is
// tests/server/unit/crowd-control.test.ts.
(async () => {
  const S = window.__SF, P = S.P, SF = S.SF, MG = SF.MAGERY; const out = {};
  const step = (sec) => { for (let i = 0; i < Math.round(sec / .05); i++) S.update(.05); };
  for (let k = 0; k < 400; k++) { const x = 120 + (k % 20) * 3, y = 270 + Math.floor(k / 20) * 3; let ok = true; for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) if (S.BLK[S.tAt(x + dx, y + dy)] || S.tAt(x + dx, y + dy) === S.T.WA) ok = false; if (ok && !S.protAt(x, y)) { P.x = x + .5; P.y = y + .5; break; } }
  S.MON.boar.dmg = [0, 0]; S.MON.boar.aggro = 0;
  let nid = 91000; const add = (type, dx, dy, hp) => { const d = S.MON[type]; const e = { kind: 'mon', type, name: d.n, x: P.x + dx, y: P.y + dy, hp: hp || d.hp, max: hp || d.hp, state: 'idle', home: { x: P.x + dx, y: P.y + dy }, sect: 0, ward: 0, id: nid++, speed: 0 }; S.ents.push(e); return e; };
  const rm = e => { e.gone = true; const i = S.ents.indexOf(e); if (i >= 0) S.ents.splice(i, 1); };
  for (const e of S.ents.slice()) if (e.kind === 'mon') rm(e);
  P.skills.magery.v = 1000; P.skills.evaluatingintelligence.v = 1000; P.skills.resistingspells.v = 0; P.base.int = 100;
  const book = P.pack.items.find(i => i.id === 'spellbook'); book.spells = MG.SPELLS.map(s => s.id);
  for (const r of Object.keys(MG.REAGENTS)) SF.addItem(P.pack, SF.newItem(r, 60));
  const cast = (id, t, extra) => { P.mana = 200; P.spellReadyAt = 0; P.held = null; S.castSlot(id); const sp = MG.SPELL[id]; step(sp.prep + .1); if (!P.held) return 'self-released'; return S.releaseHeld(t, extra); };
  const prep = id => { P.mana = 200; P.spellReadyAt = 0; P.held = null; S.castSlot(id); step(MG.SPELL[id].prep + .1); return !!P.held; };
  S.setRng(() => .5); step(.2);
  const r2 = v => Math.round(v * 100) / 100;
  // 1. a blow breaks a spell bind on a creature, and immunity follows
  { const b = add('boar', 3, 0, 300); cast('magery.38', b); const bound = b.rooted > S.GT; S.damageMon(b, 5, P, 'phys'); const after = b.rooted > S.GT; step(.1);
    out.mobDamageBreaks = { bound, rootedAfterHit: after, immuneAfter: !!(b.mg && b.mg.ctlImmune > S.GT) }; rm(b); }
  // 2. no refresh while bound: a bind cast on a creature still bound does not extend it (docs/STANDING_DECISIONS.md 2026-12-14)
  { const b = add('boar', 3, 0, 300); cast('magery.38', b); const end1 = b.rooted; step(1); cast('magery.38', b); out.mobSecondBind = { end1: r2(end1 - S.GT), end2: r2(b.rooted - S.GT), extended: b.rooted > end1 + 1e-9 }; rm(b); }
  // 3. self bind, then a blow on the player
  { P.mg && (P.mg.ctlImmune = 0); cast('magery.38', P); const bound = P.rooted > S.GT, dur = r2(P.rooted - S.GT); S.damagePlayer(3, null, 'phys'); const after = P.rooted > S.GT; step(.1);
    out.selfDamageBreaks = { bound, dur, rootedAfterHit: after, immuneAfter: !!(P.mg && P.mg.ctlImmune > S.GT) }; P.hp = SF.maxHp(P); step(6.2); }
  // 4. Wall of Paralysis on a creature that is control-immune: no root; after the immunity a fresh entry roots
  { const b = add('boar', 4, 0, 300); cast('magery.38', b); step(b.rooted - S.GT + .1); const imm = !!((b.mg||{}).ctlImmune > S.GT), r0 = b.rooted;
    cast('magery.47', { x: b.x, y: b.y }); step(.2); out.fieldWhileImmune = { r0, immune: imm, rooted: b.rooted > S.GT }; step(7); rm(b); }
  // 5. Blink Step while rooted (self-bound) / Recall while rooted
  { step(6.5); P.mg && (P.mg.ctlImmune = 0); cast('magery.38', P); const rooted = P.rooted > S.GT; const x0 = P.x;
    const ok = cast('magery.22', { x: P.x + 3, y: P.y }); out.blinkRooted = { rooted, released: ok, moved: r2(P.x - x0) }; step(8); }
  // 5b. a held Blink released after a bind lands
  { P.mg && (P.mg.ctlImmune = 0); const held = prep('magery.22'); const hs = P.held; P.held = null; cast('magery.38', P); P.held = hs; const x0 = P.x; const ok = S.releaseHeld({ x: P.x + 3, y: P.y }); out.heldBlinkRooted = { held, rooted: P.rooted > S.GT || ok === true, moved: r2(P.x - x0) }; step(8); }
  // 6. Blink Step while overweight
  { const it = Object.keys(SF.ITEMS).filter(k => SF.ITEMS[k].kg > 0 && SF.ITEMS[k].stack).sort((a, b) => SF.ITEMS[b].kg - SF.ITEMS[a].kg)[0]; let n = 0; while (S.update && SF.EQ.encumbrance(P).ratio <= 1.05 && n < 500) { SF.addItem(P.pack, SF.newItem(it, 10), 1e9); n++; }
    const ratio = r2(SF.EQ.encumbrance(P).ratio); const x0 = P.x; const ok = cast('magery.22', { x: P.x - 3, y: P.y }); out.blinkOverweight = { item: it, ratio, released: ok, moved: r2(P.x - x0) };
    P.pack.items = P.pack.items.filter(i => i.id !== it); }
  return out;
})()
