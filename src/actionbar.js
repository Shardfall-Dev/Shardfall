/* The bottom action bar (controls programme stage C5, docs/design/CONTROLS_PROGRAMME.md): twelve slots, bottom centre, keys 1 2 3 4 5 6 7 8 9 0 - =.
   A slot is a shortcut to something the character has or can do ({ k: 'spell' | 'item' | 'act', id }, the same entries the server's hotbar holds,
   P.hotbar[0..11]). Dragging a backpack item onto a slot only writes that reference: the item itself never moves, is never used up, dropped or
   traded. Pressing a slot (mouse, touch or key) runs inputRun('slot:N') in src/keys.js, the one resolver every input uses, offline and online.
   Layout choices (scale, position, lock, hiding empty slots, compact) belong to this device and character (localStorage), not to the save.
   The round three-slot bar stays in the page (hidden) because older code and the gamepad still address it; the page buttons are not shown. */
const ABX = { pref: null, key: null, sig: [], pend: -1, bars: [], bpref: null, bkey: null, setBar: 0, move: false, tipEl: null, pickEl: null, pickSlot: -1, drag: -1, last: 0, page: 0 };   // page: which six slots a folded phone bar shows (0: 1-6, 1: 7-12)
const AB_ACT_ITEM = { bandother: 'bandage', firstaid: 'bandage' };   // abilities drawn with an item's own icon until they have art of their own
const AB_DEF = { scale: 1, dx: 0, dy: 0, lock: false, hideEmpty: false, compact: false, gap: 3 };
const AB_SCALES = [.7, .85, 1, 1.15, 1.3, 1.5];
/* the extra bars (owner, 2026-12-19: "like in WoW, you can choose one, two, three, horizontal or vertical"; "in bar settings you choose which one,
   what spacing and what size"; "then move around"): bars 2, 3 and 4, twelve slots each, P.hotbar[12..47] (kept by the server like the main
   bar's twelve). Each is shown or not, horizontal or vertical, has its own size and spacing and goes anywhere on the screen (Move bars).
   Their keys are slot:13 .. slot:48, unbound until the player binds them (Quick Bind, or Options, Keys). Layout: this device and character. */
const AB_GAPS = [0, 1, 2, 3, 4, 6, 8, 10, 12];
const AB_XDEF = [{ on: false, o: 'h', scale: 1, gap: 3, x: null, y: null }, { on: false, o: 'v', scale: 1, gap: 3, x: null, y: null }, { on: false, o: 'v', scale: 1, gap: 3, x: null, y: null }];
const abSlotName = i => i < HOTBAR_SLOTS ? 'Slot ' + (i + 1) : 'Bar ' + (Math.floor(i / HOTBAR_SLOTS) + 1) + ' slot ' + (i % HOTBAR_SLOTS + 1);
const AB_FALLBACK = { hide: 'Hide', track: 'Track', meditate: 'Meditate', brace: 'Brace' };
/* Bandage other has the bandage's picture too: a second person in the corner tells it from Bandage self */
const AB_ACT_MARK = { bandother: '<svg class="abwho" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.4"/><path d="M8 2.9a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5M3.4 13c.2-2.9 2-4.3 4.6-4.3s4.4 1.4 4.6 4.3z"/></svg>' };
const AB_DESC = { bandage: 'Bandage yourself. Needs a bandage in your backpack.', bandother: 'Bandage an ally or a pet.', hide: 'Try to hide from sight.', track: 'Look for creatures nearby.', meditate: 'Sit and recover mana.', tame: 'Pick a creature to tame.', lore: 'Pick a creature to study.' };

function abKey() { return P ? 'shardfall.abar.v1.' + String(P.charId || P.name || 'player').slice(0, 80) : null; }
function abPref() {
  const k = abKey(); if (!k) return Object.assign({}, AB_DEF); if (ABX.pref && ABX.key === k) return ABX.pref;
  ABX.key = k; ABX.pref = Object.assign({}, AB_DEF);
  try { const o = JSON.parse(localStorage.getItem(k) || 'null'); if (o && o.v === 1 && o.p && typeof o.p === 'object') { const p = o.p; if (AB_SCALES.includes(p.scale)) ABX.pref.scale = p.scale; if (Number.isFinite(p.dx)) ABX.pref.dx = Math.round(p.dx); if (Number.isFinite(p.dy)) ABX.pref.dy = Math.round(p.dy); for (const f of ['lock', 'hideEmpty', 'compact']) ABX.pref[f] = p[f] === true; if (AB_GAPS.includes(p.gap)) ABX.pref.gap = p.gap; } } catch (_) { }
  return ABX.pref;
}
function abSavePref() { const k = abKey(); if (!k || !ABX.pref) return; try { localStorage.setItem(k, JSON.stringify({ v: 1, p: ABX.pref })); } catch (_) { log('This browser would not save the action bar layout (storage full or blocked). It works until you reload.', '#ffb070'); } }
function abXPref() {   // the extra bars' layout: [bar 2, bar 3, bar 4]
  const k = abKey() ? abKey().replace('.abar.v1.', '.abars.v1.') : null; if (!k) return AB_XDEF.map(d => Object.assign({}, d)); if (ABX.bpref && ABX.bkey === k) return ABX.bpref;
  ABX.bkey = k; ABX.bpref = AB_XDEF.map(d => Object.assign({}, d));
  try { const o = JSON.parse(localStorage.getItem(k) || 'null'); if (o && o.v === 1 && Array.isArray(o.bars)) o.bars.slice(0, 3).forEach((b, n) => { if (!b || typeof b !== 'object') return; const q = ABX.bpref[n];
    q.on = b.on === true; if (b.o === 'h' || b.o === 'v') q.o = b.o; if (AB_SCALES.includes(b.scale)) q.scale = b.scale; if (AB_GAPS.includes(b.gap)) q.gap = b.gap;
    for (const f of ['x', 'y']) if (Number.isFinite(b[f])) q[f] = Math.max(0, Math.min(8000, Math.round(b[f]))); }); } catch (_) { }
  return ABX.bpref;
}
function abXSave() { const k = abKey() ? abKey().replace('.abar.v1.', '.abars.v1.') : null; if (!k || !ABX.bpref) return; try { localStorage.setItem(k, JSON.stringify({ v: 1, bars: ABX.bpref })); } catch (_) { log('This browser would not save the action bar layout (storage full or blocked). It works until you reload.', '#ffb070'); } }
const abPhone = () => VW < 900 && VH < 520;   // a phone held sideways: smaller slots so the bar fits between the stick and the buttons

/* what a slot shows and says: one description per entry, shared by the picture, the tooltip and the state classes */
function abInfo(s) {
  if (!s) return null;
  if (s.k === 'eq') return eqInfo(s);   // controls C7: one exact item (src/equipslots.js)
  const o = { name: '', sub: '', desc: '', qty: '', cd: 0, cdMax: 0, icon: '', url: '', flags: [] };
  if (s.k === 'spell') {
    const sp = (typeof MG !== 'undefined' && MG.SPELL[s.id]) || SF.SPELL[s.id]; if (!sp) { o.name = s.id; o.flags.push('missing'); o.desc = 'This spell is no longer in the game.'; return o; }
    o.name = sp.n; o.sub = sp.mp + ' mana'; o.desc = (sp.circle ? 'Circle ' + sp.circle + ' spell. ' : '') + 'Prepares the spell; then pick a target. A prepared spell is held for about ' + (typeof MG !== 'undefined' ? MG.HOLD : 30) + ' s.';
    try { o.url = signURL(s.id) || ''; } catch (_) { }
    let known = true; try { known = knownSpells().has(s.id); } catch (_) { }
    if (!known) { o.flags.push('missing'); o.desc = 'Not in your spellbook. ' + o.desc; }
    if (known && P.mana < sp.mp) o.flags.push('nomana');
    if (P.held && P.held.sp && P.held.sp.id === s.id) o.flags.push('held');
    if (P.prep && P.prep.sp && P.prep.sp.id === s.id) o.flags.push('prep');
    return o;
  }
  if (s.k === 'act') {
    const a = ABIL[s.id]; o.name = a ? a.n : (AB_FALLBACK[s.id] || s.id); o.desc = AB_DESC[s.id] || 'A skill ability.';
    if (a && a.cd && P.cdA && P.cdA[s.id] > GT) { o.cd = P.cdA[s.id] - GT; o.cdMax = a.cd; }
    if (s.id === 'hide' && P.hidden) o.flags.push('active'); if (s.id === 'meditate' && P.meditating) o.flags.push('active');
    o.icon = o.name.replace(/\b(the|of|a)\b/gi, '').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    if (AB_ACT_ITEM[s.id] && SF.ITEMS[AB_ACT_ITEM[s.id]]) o.iconItem = AB_ACT_ITEM[s.id];   // an ability that uses an item shows that item's icon
    return o;
  }
  if (s.k === 'item') {
    const d = SF.ITEMS[s.id]; if (!d) { o.name = s.id; o.flags.push('missing'); o.desc = 'This item is no longer in the game.'; return o; }
    o.name = s.id === 'bandage' ? 'Bandage self' : d.n; const n = d.use === 'eat' ? eqCleanCount(s.id) : SF.count(P.pack, s.id); /* food: clean stacks only (a shortcut never eats a tainted one) */ o.qty = n > 0 ? String(n) : '0'; o.sub = 'in your backpack: ' + n;
    o.desc = AB_DESC[s.id] || (SF.CONSUMABLES[s.id] ? 'Use one from your backpack.' : d.use === 'eat' ? 'Eat one from your backpack.' : 'Use from your backpack.');
    if (n < 1) o.flags.push('missing');
    const c = SF.CONSUMABLES[s.id]; if (c && P.cd && (P.cd[c.fam] || 0) > GT) { o.cd = P.cd[c.fam] - GT; o.cdMax = c.cd; }
    if (s.id === 'bandage' && P.bandage) o.flags.push('active');
    return o;
  }
  o.name = '?'; o.flags.push('missing'); return o;
}
const abKeyLabel = i => { const v = kbKeyOf('slot:' + (i + 1), KB_SLOT_KEYS[i] || null); return v ? kbLabel(v) : ''; };

/* ---------- building and drawing ---------- */
function abBuild() {
  if (ABX.el) return ABX.el;
  const css = document.createElement('style');
  css.textContent = `#abar{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 8px);z-index:9;display:flex;align-items:flex-end;gap:5px;transform-origin:50% 100%;transform:translate(calc(-50% + var(--abx,0px)),var(--aby,0px)) scale(var(--abs,1));pointer-events:none;padding:4px 6px;border-radius:7px;background:linear-gradient(rgba(30,18,8,.55),rgba(12,7,3,.75));border:1px solid #120b05;box-shadow:0 0 0 1px #8c6b33,0 0 0 3px #1e1209,0 3px 10px rgba(0,0,0,.65)}
#abar>*{pointer-events:auto}#abar[hidden]{display:none}
body.online:not(.online-items) #abar{display:none}
.abrow{display:flex;gap:var(--abgap,3px)}
.abs{position:relative;width:44px;height:44px;padding:0;overflow:hidden;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;-webkit-touch-callout:none;user-select:none;font:600 10px/1.05 var(--px)}
.abs.empty{opacity:.55;background-blend-mode:multiply}
.abs.hide{display:none}
.abs .abi{position:absolute;inset:3px;border-radius:5px;background-size:cover;background-position:center;display:flex;align-items:center;justify-content:center}
.abs .abi i{pointer-events:none}.abs .abg{font:700 14px var(--wserif,Georgia,serif);color:#f0d8a0;text-shadow:0 1px 2px #000;letter-spacing:.02em;background:radial-gradient(#4a3320,#1e1209);border:1px solid #8c6b33;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center}
.abs .abk{position:absolute;left:3px;top:1px;font:700 9px var(--px);color:#f2dfa8;text-shadow:0 0 3px #000,0 0 3px #000;pointer-events:none}
.abs .abq{position:absolute;right:3px;bottom:1px;font:700 11px var(--px);color:#fff;text-shadow:0 0 3px #000,0 0 3px #000;pointer-events:none}
.abs .abc{position:absolute;inset:0;background:rgba(0,0,0,.62);pointer-events:none;transform-origin:50% 100%}
.abs .abt{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:700 15px var(--px);color:#fff;text-shadow:0 0 4px #000;pointer-events:none}
.abs.nomana .abi{filter:brightness(.55) saturate(.6) hue-rotate(-20deg)}.abs.nomana{box-shadow:0 0 0 1px #4a5aa8,0 2px 5px rgba(0,0,0,.6)}
.abs.missing .abi{filter:grayscale(1) brightness(.5)}.abs.missing .abq{color:#ff9a6a}
.abs.equipped::after{content:'';position:absolute;right:2px;top:2px;width:0;height:0;border-left:9px solid transparent;border-top:9px solid #d8b25a;filter:drop-shadow(0 0 1px #000);pointer-events:none}.abs.equipped .abk{color:#ffe7a0}
.abs.active{box-shadow:0 0 0 1px #7ee08a,0 0 10px rgba(126,224,138,.7)}
.abs.pend{box-shadow:0 0 0 1px #f0c040,0 0 12px rgba(240,192,64,.85);animation:abpend 1s ease-in-out infinite alternate}
@keyframes abpend{to{box-shadow:0 0 0 1px #f0c040,0 0 4px rgba(240,192,64,.4)}}
.abs.prep{box-shadow:0 0 0 1px #b070ff,0 0 12px rgba(176,112,255,.7)}.abs.held{box-shadow:0 0 0 1px #ffd060,0 0 14px rgba(255,208,96,.85)}
.abs.drop{box-shadow:0 0 0 2px #ffd060}.abs.srcdrag{opacity:.4}
.abs:focus-visible{outline:2px solid #ffd060;outline-offset:1px}
.abtool{width:20px;min-height:44px;display:flex;flex-direction:column;gap:2px;justify-content:center}
.abtool button{width:20px;height:20px;padding:0;border-radius:4px;font:700 12px var(--px);line-height:1;cursor:pointer;color:#f2dfa8;background:#2c1d10;border:1px solid #120b05;box-shadow:0 0 0 1px #6b5230}
.abtool button.grip{cursor:grab;touch-action:none}.abtool button[aria-pressed=true]{background:#5a4a1a;box-shadow:0 0 0 1px #ffd060}
#abtip{position:fixed;z-index:60;max-width:240px;padding:6px 9px;border-radius:5px;background:rgba(18,11,5,.96);border:1px solid #8c6b33;color:#efe3c3;font:12px/1.35 var(--wsans,system-ui);pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,.7)}
#abtip b{display:block;font:700 13px var(--wserif,Georgia,serif);color:#f0d8a0}#abtip kbd{font:700 11px var(--px);color:#ffd060}#abtip .w{color:#ff9a6a}
#abmenu{position:fixed;z-index:61;width:min(300px,92vw);max-height:min(360px,calc(70*var(--vh)));display:flex;flex-direction:column;padding:8px;border-radius:7px;background:linear-gradient(rgba(30,18,8,.96),rgba(12,7,3,.98));border:1px solid #120b05;box-shadow:0 0 0 1px #8c6b33,0 0 0 3px #1e1209,0 8px 20px rgba(0,0,0,.75);color:#efe3c3}
#abmenu{overflow:auto;box-sizing:border-box}@media (max-height:500px){#abmenu{max-height:calc(calc(100*var(--vh)) - 16px)}}   /* the bar settings are taller than a phone held sideways: their last rows and the note hung out of the box */
#abmenu h4{margin:0 0 6px;font:700 13px var(--wserif,Georgia,serif);color:#f0d8a0}
#abmenu input{width:100%;box-sizing:border-box;padding:6px 8px;margin-bottom:6px;border-radius:4px;border:1px solid #6b5230;background:#120b05;color:#efe3c3;font:14px var(--wsans,system-ui)}
#abmenu .abl{overflow:auto;flex:1;display:flex;flex-direction:column;gap:2px}
#abmenu .abl button{display:flex;align-items:center;gap:8px;text-align:left;padding:5px 7px;min-height:34px;border-radius:4px;border:1px solid transparent;background:#241709;color:#efe3c3;font:13px var(--wsans,system-ui);cursor:pointer}
#abmenu .abl button:hover,#abmenu .abl button:focus-visible{border-color:#ffd060;outline:none}
#abmenu .abl .gh{margin:6px 0 2px;font:700 10px var(--px);letter-spacing:.08em;text-transform:uppercase;color:#a8977a}
#abmenu .abl small{margin-left:auto;color:#a8977a}
#abmenu .abset{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}#abmenu .abset button{flex:1;min-height:34px;border-radius:4px;border:1px solid #6b5230;background:#2c1d10;color:#f2dfa8;font:12px var(--px);cursor:pointer}
@media (pointer:coarse){.abs{width:48px;height:48px}.abtool{width:26px}.abtool button{width:26px;height:26px}}
.abs{touch-action:none}
.abtg{display:none;position:absolute;right:0;bottom:calc(100% + 22px);gap:3px;pointer-events:auto}#abar.tch .abtg{display:flex}
.abtg button{width:44px;height:44px;padding:0;border-radius:6px;font:700 10px/1.1 var(--px);color:#f2dfa8;cursor:pointer;touch-action:manipulation;background:linear-gradient(#3a2714,#1c1108);border:1px solid #120b05;box-shadow:0 0 0 1px #8c6b33,0 2px 5px rgba(0,0,0,.6)}
.abtg button:active{box-shadow:0 0 0 1px #ffd060}
#abar.two{align-items:stretch}#abar.two .abrow{display:grid;grid-template-columns:repeat(6,auto);grid-auto-flow:row}
#abar.two .abtool{width:44px;min-height:0;flex-direction:column;gap:3px;justify-content:stretch}#abar.two .abtool button{width:44px;height:44px;flex:1;font-size:16px}
#abghost{position:fixed;z-index:80;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:7px;pointer-events:none;opacity:.9;box-shadow:0 0 0 2px #ffd060,0 6px 14px rgba(0,0,0,.7);overflow:hidden;background:#241709}
#abghost .abi{position:absolute;inset:3px;display:flex;align-items:center;justify-content:center;background-size:cover;background-position:center}
.abtool .flip{display:none}
#abar.fold{align-items:center}#abar.fold .abs.pgoff{display:none}
#abar.fold .abtg{display:flex;position:static;order:-1;margin-right:3px}#abar.fold .abtool{flex-direction:row;width:auto;min-height:0;gap:3px}
#abar.fold .abtool button{width:40px;height:44px;font-size:15px}#abar.fold .abtool .grip{display:none}#abar.fold .abtool .flip{display:block;font:700 11px/1.05 var(--px)}
.abs .abwho{position:absolute;right:-2px;bottom:-2px;width:20px;height:20px;pointer-events:none}.abwho circle{fill:#1f5a2c;stroke:#e9d9a6;stroke-width:1.2}.abwho path{fill:#fff3d0}
/* a phone held sideways that is too narrow for the folded bar as it is: slots of 44 px, less air, and the settings button moves into the slot
   chooser. When even that is too wide the target strip stands above the row (.up) */
#abar.tight{gap:2px;padding:4px 2px}#abar.tight .abs{width:44px;height:44px}#abar.tight .abrow,#abar.tight .abtg{gap:2px}#abar.tight .abtg{margin-right:0}
#abar.tight .abtool{gap:0}#abar.tight .abtool .cfg{display:none}#abar.tight .abtool .flip{width:44px}
#abar.fold.up .abtg{position:absolute;order:0}
.slot,#b-page{display:none!important}
.abx{position:fixed;left:0;top:0;z-index:9;display:flex;padding:4px;border-radius:7px;transform-origin:0 0;transform:scale(var(--abs,1));pointer-events:none;background:linear-gradient(rgba(30,18,8,.55),rgba(12,7,3,.75));border:1px solid #120b05;box-shadow:0 0 0 1px #8c6b33,0 0 0 3px #1e1209,0 3px 10px rgba(0,0,0,.65)}
.abx>*{pointer-events:auto}.abx[hidden]{display:none}body.online:not(.online-items) .abx{display:none}
.abx.v .abrow{flex-direction:column}.abx.abhl,#abar.abhl{box-shadow:0 0 0 2px #ffd060,0 0 0 4px #1e1209,0 0 16px rgba(255,208,96,.6)}
.abmv{display:none;position:absolute;inset:-3px;z-index:3;border:2px dashed #ffd060;border-radius:8px;background:rgba(60,40,10,.6);color:#fff3c8;font:700 13px var(--px);align-items:center;justify-content:center;cursor:move;touch-action:none;text-shadow:0 1px 2px #000;pointer-events:auto}
body.abmove .abmv{display:flex}.abx.v .abmv{writing-mode:vertical-rl}
#abmovebar{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 64px);transform:translateX(-50%);z-index:62;display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:7px;background:linear-gradient(rgba(30,18,8,.96),rgba(12,7,3,.98));border:1px solid #120b05;box-shadow:0 0 0 1px #8c6b33,0 6px 16px rgba(0,0,0,.7);color:#efe3c3;font:13px var(--wsans,system-ui)}
#abmovebar button{min-height:34px;padding:0 12px;border-radius:4px;border:1px solid #6b5230;background:#2c1d10;color:#f2dfa8;font:12px var(--px);cursor:pointer}
#abmenu .abset button[aria-selected=true],#abmenu .abset button[aria-pressed=true]{background:#5a4a1a;box-shadow:0 0 0 1px #ffd060;color:#fff3c8}
#abmenu .abset.abbars button{flex:1 1 0;min-width:0}#abmenu .abv{margin:6px 0 0;font:700 10px var(--px);letter-spacing:.06em;text-transform:uppercase;color:#a8977a}`;
  document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'abar'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Action bar, keys 1 to 0, minus and equals'); el.hidden = true;
  let h = '<div class="abrow">'; for (let i = 0; i < HOTBAR_SLOTS; i++) h += `<button type="button" class="abs empty" data-i="${i}" data-drop="abar:${i}" draggable="true"><span class="abi"></span><span class="abk"></span><span class="abq"></span><span class="abc" hidden></span><span class="abt"></span></button>`;
  h += '</div><div class="abtool"><button type="button" class="grip" aria-label="Move the action bar (drag)" title="Drag to move the bar">⠿</button><button type="button" class="flip" aria-label="Show slots 7 to 12" title="Other six slots">7–12</button><button type="button" class="cfg" aria-label="Action bar settings" title="Settings" aria-haspopup="dialog">⚙</button></div>';
  h += '<div class="abmv" aria-hidden="true">Bar 1</div>';   // Move bars: drag the bar by this cover
  h += '<div class="abtg" role="group" aria-label="Targets (touch)"><button type="button" data-tg="tgt:last" aria-label="Last target">Last</button><button type="button" data-tg="tgt:current" aria-label="Target current selection">Target</button><button type="button" data-tg="tgt:self" aria-label="Target yourself">Self</button></div>';
  el.innerHTML = h; document.body.appendChild(el); ABX.el = el;
  const btn = i => `<button type="button" class="abs empty" data-i="${i}" data-drop="abar:${i}" draggable="true"><span class="abi"></span><span class="abk"></span><span class="abq"></span><span class="abc" hidden></span><span class="abt"></span></button>`;
  for (let b = 1; b < HOTBAR_BARS; b++) {   // bars 2, 3 and 4: the same slots, P.hotbar[12 b .. 12 b + 11]
    const x = document.createElement('div'); x.id = 'abar' + (b + 1); x.className = 'abx'; x.dataset.bar = String(b); x.setAttribute('role', 'toolbar'); x.setAttribute('aria-label', 'Action bar ' + (b + 1)); x.hidden = true;
    let hx = '<div class="abrow">'; for (let k = 0; k < HOTBAR_SLOTS; k++) hx += btn(b * HOTBAR_SLOTS + k); x.innerHTML = hx + `</div><div class="abmv" aria-hidden="true">Bar ${b + 1}</div>`;
    document.body.appendChild(x); ABX.bars.push(x);
  }
  ABX.slots = [...el.querySelectorAll('.abs'), ...ABX.bars.flatMap(x => [...x.querySelectorAll('.abs')])]; ABX.sig = new Array(ABX.slots.length).fill(null);
  const tip = document.createElement('div'); tip.id = 'abtip'; tip.hidden = true; document.body.appendChild(tip); ABX.tipEl = tip;
  abWire(el); ABX.bars.forEach(x => abWire(x)); return el;
}

/* A phone or tablet (touch, or a screen the single row would not fit): two rows of six, slots of at least 44 px, kept clear of the Attack cluster,
   the Say button, a controller's diamonds, the player frame and the safe areas. Desktop keeps the old single row and its old maths. */
const abCoarse = () => !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
function abSafe() {
  let pr = ABX.probe; if (!pr) { pr = ABX.probe = document.createElement('div'); pr.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(pr); }
  const c = getComputedStyle(pr); return { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 };
}
function abVisRect(sel) { const e = document.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; }
function abApplyLayout() {
  const p = abPref(), el = abBuild(), vw = VW || innerWidth, vh = VH || innerHeight;
  const touch = abPhone() || abCoarse(), padon = document.body.classList.contains('padon');
  el.classList.toggle('tch', touch);
  if (!touch && !padon) {   // a computer: the old layout, untouched
    el.classList.remove('two', 'fold', 'tight', 'up'); document.documentElement.style.removeProperty('--abh'); const small = p.compact;
    ABX.nat = el.offsetWidth || ABX.nat || 0;
    const lim = Math.max(0, vw / 2 - 40), dx = Math.max(-lim, Math.min(lim, p.dx)), dy = Math.max(-(vh - 120), Math.min(40, p.dy));
    el.style.setProperty('--abx', Math.round(dx) + 'px'); el.style.setProperty('--aby', dy + 'px'); el.style.setProperty('--abs', String(p.scale * (small ? .78 : 1)));
  } else {
    const sf = abSafe(); let L = sf.l + 8, R = vw - sf.r - 8;
    const sayEl = document.getElementById('b-say'); if (sayEl && sayEl.style.top) Object.assign(sayEl.style, { left: '', right: '', top: '', bottom: '' });   // back to its stylesheet place before measuring
    const upright = !padon && vh > vw && vw <= 620, act = padon || upright ? null : abVisRect('#act'), dl = padon ? abVisRect('.pdia.l') : null, dr = padon ? abVisRect('.pdia.r') : null;
    const meet = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    let say = abVisRect('#b-say'); const sayOn = say && (meet(say, dl) ? dl : meet(say, dr) ? dr : null); if (sayOn) say = null;   // a controller's diamond sits over Say: Say moves beside it (below)
    if (upright) say = null;   // a phone held upright: Attack and Say stand above the bar (src/head.html), which takes the whole width
    if (act) R = Math.min(R, act.left - 6); if (say) L = Math.max(L, say.right + 6); if (dl) L = Math.max(L, dl.right + 6); if (dr) R = Math.min(R, dr.left - 6);
    ABX.slots.forEach((b, i) => b.classList.toggle('hide', p.hideEmpty && !P.hotbar[i] && ABX.pend !== i && ABX.pickSlot !== i));
    el.classList.remove('two', 'fold', 'tight', 'up'); el.style.setProperty('--abs', '1'); const w1 = el.offsetWidth || 1;
    /* a phone held sideways: one row of six (the target strip beside it, a button for the other six) when that fits at full size, so the
       bar keeps clear of the ground just below the player (QA 2026-12-18 gap 1); two rows of six where it does not */
    let fold = false; if (abPhone() || vh < 520 || upright) { el.classList.add('fold'); if (upright) el.classList.add('tight', 'up'); abPageShow(); fold = upright || el.offsetWidth <= R - L;   // upright, two rows and their tabs took the third of the screen a newcomer needed (2026-12-28)
      if (!fold && !padon) { el.classList.add('tight'); if (el.offsetWidth > R - L) el.classList.add('up'); fold = true; }
      if (!fold) el.classList.remove('fold'); }
    const two = !fold && (abPhone() || w1 > R - L); el.classList.toggle('two', two);
    const w = el.offsetWidth || w1, h = el.offsetHeight || 60, sw = (ABX.slots[0] && ABX.slots[0].offsetWidth) || 44;
    let s = Math.max(p.scale, two || fold ? 44 / sw : 0); if (w * s > R - L) s = Math.max(.8, (R - L) / w);
    const half = w * s / 2; let cx = vw / 2 + p.dx; cx = R - L < 2 * half ? (L + R) / 2 : Math.max(L + half, Math.min(R - half, cx));
    const top0 = vh - sf.b - 8 - (upright && document.body.classList.contains('online') ? 50 : 0) - h * s, me = abVisRect('#me'); let dy = Math.min(0, p.dy);
    if (me) dy = Math.max(dy, me.bottom + 6 + (fold && !el.classList.contains('up') ? 20 : 70) - top0);   // the strip and the tabs above the bar stay below the player frame
    el.style.setProperty('--abx', Math.round(cx - vw / 2) + 'px'); el.style.setProperty('--aby', Math.round(dy) + 'px'); el.style.setProperty('--abs', String(s));
    if (sayOn) {   // QA 2026-12-18 gap 3: on a phone with a controller the left diamond covered Say; it stands just inside that diamond, above the bar's tabs
      const sw2 = sayEl.offsetWidth || 42, sh = sayEl.offsetHeight || 42, top = Math.max(sf.t + 4, top0 + dy - 22 - 6 - sh);
      const x = sayOn === dl ? sayOn.right + 8 : sayOn.left - 8 - sw2;
      Object.assign(sayEl.style, { left: Math.round(x) + 'px', right: 'auto', top: Math.round(top) + 'px', bottom: 'auto' });
    }
    ABX.nat = w; document.documentElement.style.setProperty('--abh', Math.round(h * s) + 'px');
  }
  abClearPlayer(el, touch || padon);
  ABX.slots.forEach((b, i) => { const empty = !P.hotbar[i]; b.classList.toggle('hide', p.hideEmpty && empty && ABX.pend !== i && ABX.pickSlot !== i && !ABX.addOpen && !ABX.move); });
  abPageShow();
  el.querySelector('.grip').hidden = p.lock; el.querySelector('.grip').disabled = p.lock;
  el.style.setProperty('--abgap', p.gap + 'px');
  abLayoutX();
}
/* The ground a control may never take: the player's own figure and the tile it stands on. The camera keeps the player's feet at
   (VW / 2, VH / 2 + 34 world px) on every screen (render(), src/game.js), so the box follows the screen size and the zoom. */
function playerKeepOut() { const z = DP / (DPR || 1), x = (VW || innerWidth) / 2, y = (VH || innerHeight) / 2 + 34 * z; return { left: x - 30 * z, right: x + 30 * z, top: y - 62 * z, bottom: y + 12 * z }; }
/* the target strip (Last, Target, Self) stands at the right end of the bar. Where that would take the player's ground (QA 2026-12-23: at
   568x320 a tap on the player pressed Target) it moves along the bar: to the left end, else just beside the player. A bar the player dragged
   keeps its own place; only the strip moves. */
function abClearPlayer(el, touch) {
  const tg = el.querySelector('.abtg'); if (tg.style.left) { tg.style.left = ''; tg.style.right = ''; }
  if (!touch || (el.classList.contains('fold') && !el.classList.contains('up')) || el.hidden) return;
  const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const keep = playerKeepOut(); let r = tg.getBoundingClientRect(); if (!r.width || !meet(r, keep)) return;
  const bar = el.getBoundingClientRect(), s = r.width / (tg.offsetWidth || r.width), vw = VW || innerWidth;
  const others = ['#b-say', '#act', '#me', '#obj', '#topr', '#tgt', '.pdia.l', '.pdia.r'].map(abVisRect).filter(Boolean);
  for (const x of [bar.left, keep.left - 4 - r.width, keep.right + 4]) {
    const c = { left: x, right: x + r.width, top: r.top, bottom: r.bottom };
    if (x < 0 || c.right > vw || meet(c, keep) || others.some(o => meet(c, o))) continue;
    tg.style.left = Math.round((x - bar.left) / s - el.clientLeft) + 'px'; tg.style.right = 'auto'; return;
  }
}
/* the extra bars: each where the player put it (kept on the screen), or, the first time, a horizontal bar above the main bar and the vertical
   ones down the right side, below the minimap. A phone held sideways shows the main bar only (there is no room). */
function abLayoutX() {
  if (!ABX.bars.length) return; const xp = abXPref(), vw = VW || innerWidth, vh = VH || innerHeight, main = ABX.el, off = main.hidden || abPhone();
  const mr = off ? null : main.getBoundingClientRect(), tr = abVisRect('#topr'), act = abVisRect('#act'), top = tr ? tr.bottom + 8 : 60; let hy = mr ? mr.top - 26 : vh - 90, vx = vw - 8, low = false;
  ABX.bars.forEach((x, n) => { const q = xp[n], show = q.on && !off; if (x.hidden === show) x.hidden = !show; if (!show) return;
    x.classList.toggle('v', q.o === 'v'); x.classList.toggle('abhl', ABX.pickSlot === -2 && ABX.setBar === n + 1); x.style.setProperty('--abgap', q.gap + 'px'); x.style.setProperty('--abs', String(q.scale));
    const w = x.offsetWidth * q.scale, h = x.offsetHeight * q.scale; let X = q.x, Y = q.y;
    if (X === null || Y === null) { if (q.o === 'h') { hy -= h + 6; X = (mr ? mr.left + mr.width / 2 : vw / 2) - w / 2; Y = hy; } else {   // down the right edge between the minimap and the Attack buttons; where a column does not fit there, the columns stand just left of those buttons, down to the bottom
        if (act && !low && top + h > act.top - 6) { low = true; vx = Math.min(vx, act.left - 6); }
        vx -= w; X = vx; vx -= 6; Y = low ? Math.max(top, vh - 8 - h) : Math.max(top, Math.min((vh - h) / 2, act ? act.top - 6 - h : vh)); } }
    X = Math.max(0, Math.min(vw - w, X)); Y = Math.max(0, Math.min(vh - h, Y)); x.style.left = Math.round(X) + 'px'; x.style.top = Math.round(Y) + 'px';
  });
  main.classList.toggle('abhl', ABX.pickSlot === -2 && ABX.setBar === 0 && ABX.bars.some(x => !x.hidden));
}
/* Move bars (ElvUI's unlock): every bar shows a cover with its name; drag a cover to put the bar anywhere; Done (or Escape) keeps the places */
function abMove(on) {
  ABX.move = !!on; document.body.classList.toggle('abmove', ABX.move); let b = document.getElementById('abmovebar');
  if (ABX.move && !b) { b = document.createElement('div'); b.id = 'abmovebar'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'Move bars');
    b.innerHTML = '<span>Drag a bar to move it.</span><button type="button" data-x="reset">Reset places</button><button type="button" data-x="done">Done</button>'; document.body.appendChild(b);
    b.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.x === 'done') abMove(false); else { const p = abPref(); p.dx = 0; p.dy = 0; abSavePref(); abXPref().forEach(q => { q.x = q.y = null; }); abXSave(); abApplyLayout(); } }); }
  if (!ABX.move && b) b.remove(); ABX.sig.fill(null); abRefresh();
}

function abRefresh() {
  if (!P || typeof P.hotbar === 'undefined') return; const el = abBuild(); const show = !SCREEN && !P.ghost;
  if (el.hidden === show) el.hidden = !show; if (!show) { abTipHide(); ABX.bars.forEach(x => { x.hidden = true; }); return; }
  hotbarFill(P);
  if (ABX.pend >= 0 && !AIM && !P.held && !P.prep && !P.task) ABX.pend = -1;
  for (let i = 0; i < ABX.slots.length; i++) {
    const s = P.hotbar[i], b = ABX.slots[i], inf = abInfo(s), kl = abKeyLabel(i);
    const sig = JSON.stringify([s, kl, inf && [inf.name, inf.qty, Math.ceil(inf.cd), inf.flags.join()], ABX.pend === i, abPref().lock]);
    if (ABX.sig[i] === sig) continue; ABX.sig[i] = sig;
    const ic = b.querySelector('.abi'), q = b.querySelector('.abq'), c = b.querySelector('.abc'), t = b.querySelector('.abt');
    b.classList.toggle('empty', !inf);
    for (const f of ['nomana', 'missing', 'active', 'prep', 'held', 'equipped']) b.classList.toggle(f, !!(inf && inf.flags.includes(f)));
    b.classList.toggle('pend', ABX.pend === i); b.disabled = false;
    b.querySelector('.abk').textContent = kl;
    if (!inf) { ic.innerHTML = ''; ic.style.backgroundImage = ''; q.textContent = ''; c.hidden = true; t.textContent = ''; b.setAttribute('aria-label', abSlotName(i) + ', empty' + (kl ? ', key ' + kl : '')); b.draggable = false; continue; }
    b.draggable = !abPref().lock;
    if (inf.url) { ic.innerHTML = inf.badge ? `<span class="abbd">${esc(inf.badge)}</span>` : ''; ic.style.backgroundImage = `linear-gradient(rgba(8,12,24,.05),rgba(8,12,24,.35)),url(${inf.url})`; }   // badge: which of the shared targeting reticles (src/action-icons.js)
    else if (s.k === 'item' && SF.ITEMS[s.id]) { ic.style.backgroundImage = ''; ic.innerHTML = bagIcon({ id: s.id }, 34); }
    else if (s.k === 'eq' && SF.ITEMS[s.id]) { ic.style.backgroundImage = ''; ic.innerHTML = bagIcon(inf.item || { id: s.id }, 34); }
    else if (inf.iconItem && SF.ITEMS[inf.iconItem]) { ic.style.backgroundImage = ''; ic.innerHTML = bagIcon({ id: inf.iconItem }, 34) + (AB_ACT_MARK[s.id] || ''); }   // a catalogue action with an item picture (crafting, smelting, Bandage other)
    else { ic.style.backgroundImage = ''; ic.innerHTML = `<span class="abg">${esc(inf.icon || '?')}</span>`; }
    q.textContent = inf.qty; c.hidden = !inf.cd; if (inf.cd) c.style.transform = 'scaleY(' + Math.min(1, inf.cd / (inf.cdMax || inf.cd)) + ')'; t.textContent = inf.cd ? Math.ceil(inf.cd) : '';
    b.setAttribute('aria-label', abSlotName(i) + ': ' + inf.name + (inf.qty ? ', ' + inf.qty + ' left' : '') + (kl ? ', key ' + kl : '') + (inf.flags.includes('equipped') ? ', equipped' : '') + (inf.flags.includes('missing') ? ', unavailable' : '') + (inf.flags.includes('nomana') ? ', not enough mana' : ''));
  }
  if (abLaySig() !== ABX.laid) { abApplyLayout(); ABX.laid = abLaySig(); }
}
/* what the layout reads. abRefresh runs some 8 times a second, and laying the bar out again each time (it takes the bar's classes off, measures,
   and puts them back) was about 6 % of a slowed phone's time in town (2026-12-23); it is done only when one of these has changed. */
function abLaySig() {
  const box = s => { const r = abVisRect(s); return r ? [r.left, r.top, r.width, r.height].map(Math.round).join() : ''; };
  return [VW, VH, DP, DPR, document.body.className, ABX.el && ABX.el.className.replace('abhl', ''), ABX.el && ABX.el.hidden, ABX.el && ABX.el.offsetWidth, ABX.el && ABX.el.offsetHeight, JSON.stringify(abPref()), JSON.stringify(abXPref()), ABX.sig.join(), ABX.pend, ABX.pickSlot, ABX.addOpen, ABX.move, ...['#act', '#b-say', '#me', '#obj', '#topr', '#tgt', '.pdia.l', '.pdia.r'].map(box)].join('|');
}

/* ---------- tooltip ---------- */
function abTip(i) {
  if (typeof QB !== 'undefined' && QB.on) return abTipHide();   // Quick Bind shows its own card for the slot: two cards lay over each other and over its buttons
  const inf = abInfo(P.hotbar[i]), kl = abKeyLabel(i), t = ABX.tipEl; if (!t) return;
  let h; if (!inf) h = `<b>${abSlotName(i)}</b>Empty. Right-click or hold to choose an action, or drag a spell, ability or item here.${kl ? ` <kbd>${esc(kl)}</kbd>` : ''}`;
  else { h = `<b>${esc(inf.name)}</b>${esc(inf.desc)}`; if (inf.sub) h += `<br>${esc(inf.sub)}`; if (inf.cd) h += `<br>Ready in ${Math.ceil(inf.cd)} s`;
    if (inf.flags.includes('nomana')) h += '<br><span class="w">Not enough mana.</span>'; if (inf.flags.includes('missing')) h += '<br><span class="w">' + esc(inf.why || (P.hotbar[i].k === 'item' ? 'None in your backpack.' : 'Not available.')) + '</span>';
    if (inf.flags.includes('equipped')) h += '<br>Equipped now.';
    if (kl) h += `<br>Key <kbd>${esc(kl)}</kbd>`; }
  t.innerHTML = h; t.hidden = false; const r = ABX.slots[i].getBoundingClientRect(), w = t.offsetWidth, hh = t.offsetHeight;
  t.style.left = Math.max(4, Math.min((VW || innerWidth) - w - 4, r.left + r.width / 2 - w / 2)) + 'px'; t.style.top = Math.max(4, r.top - hh - 8) + 'px';
}
function abTipHide() { if (ABX.tipEl) ABX.tipEl.hidden = true; }

/* ---------- setting a slot ---------- */
function abSet(i, entry) {   // one place writes a slot; online the page's own sync sends the whole bar to the server (src/online.js owHotbarSend)
  if (!P) return; hotbarFill(P); P.hotbar[i] = entry ? (entry.k === 'eq' ? { k: 'eq', id: entry.id, ref: entry.ref } : { k: entry.k, id: entry.id }) : null; ABX.sig[i] = null;
  if (!ONW) { try { save(); } catch (_) { } } refreshHud();
}
function abSwap(a, b) { if (a === b) return; hotbarFill(P); const t = P.hotbar[a]; P.hotbar[a] = P.hotbar[b]; P.hotbar[b] = t; ABX.sig[a] = ABX.sig[b] = null; if (!ONW) { try { save(); } catch (_) { } } refreshHud(); }
const abUsable = id => id === 'bandage' || !!SF.CONSUMABLES[id] || !!(SF.ITEMS[id] && SF.ITEMS[id].use === 'eat');
function abDropItem(src, i) {   // a backpack item onto a slot: a shortcut to its kind; the item stays where it is
  const [k, v] = src.split(':'); if (k !== 'pack' && k !== 'eq') return;
  const it = k === 'eq' ? P.equip[v] : findU(P.pack, v); if (!it) return;
  if (SF.ITEMS[it.id] && SF.ITEMS[it.id].slot) {   // controls C7: gear makes a shortcut to this very item, never to its kind
    const e = eqEntryFor(it); if (!e) { log(SF.itemName(it) + ' cannot be put on the bar yet (the server has not named it).', '#ffb070'); return; }
    abSet(i, e); log(SF.itemName(it) + ' is on ' + abSlotName(i).toLowerCase() + ': that key equips this very item. It stays where it is.'); return;
  }
  if (!abUsable(it.id)) { log(SF.itemName(it) + ' has no use to put on the bar.', '#ffb070'); return; }
  abSet(i, { k: 'item', id: it.id }); log(SF.ITEMS[it.id].n + ' is on ' + abSlotName(i).toLowerCase() + '. The item stays in your backpack.');
}
{ const base = performDrop; performDrop = function (src, dst, at) { if (dst && /^abar:\d+$/.test(dst)) { const i = +dst.slice(5); if (i >= 0 && i < HOTBAR_ALL) abDropItem(src, i); renderPanel(); return; } return base(src, dst, at); }; }

/* ---------- the picker: search every spell, ability and consumable the character can put on a slot ---------- */
function abChoices() {
  const out = [];
  try { const known = knownSpells(); for (const sp of MG.SPELLS) if (known.has(sp.id)) out.push({ g: 'Spells', k: 'spell', id: sp.id, n: sp.n, s: sp.mp + ' mana' }); } catch (_) { }
  try { for (const [id, n] of ABIL_LIST) if (ABIL[id] || ['hide', 'track', 'meditate'].includes(id)) out.push({ g: 'Abilities', k: 'act', id, n: n.replace(/ \(.*\)$/, ''), s: '' }); } catch (_) { }
  const seen = new Set(); for (const it of P.pack.items) { if (seen.has(it.id) || !SF.ITEMS[it.id] || !abUsable(it.id)) continue; seen.add(it.id); out.push({ g: 'Items', k: 'item', id: it.id, n: it.id === 'bandage' ? 'Bandage self' : SF.ITEMS[it.id].n, s: '×' + SF.count(P.pack, it.id) }); }
  if (!seen.has('bandage')) out.push({ g: 'Items', k: 'item', id: 'bandage', n: 'Bandage self', s: '×0' });
  for (const [it, w] of [...Object.values(P.equip || {}).filter(Boolean).map(x => [x, 'worn']), ...P.pack.items.map(x => [x, ''])]) { const e = eqEntryFor(it); if (e) out.push({ g: 'Equipment', k: 'eq', id: it.id, ref: e.ref, n: (SF.EQ.fullName ? SF.EQ.fullName(it) : SF.itemName(it)), s: w || (it.cond !== undefined && it.cond <= 0 ? 'broken' : '') }); }   // controls C7: each owned piece by itself
  return out;
}
function abPickClose() { if (ABX.pickEl) { ABX.pickEl.remove(); ABX.pickEl = null; } const was = ABX.pickSlot; ABX.pickSlot = -1; if (was >= 0) { const f = ABX.slots && ABX.slots[was]; if (f) f.focus(); } if (was === -2 && ABX.el) abLayoutX(); }
function abPick(i) {
  abPickClose(); abTipHide(); ABX.pickSlot = i; const m = document.createElement('div'); m.id = 'abmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Choose an action for ' + abSlotName(i).toLowerCase());
  const all = abChoices();
  m.innerHTML = `<h4>${abSlotName(i)}${abKeyLabel(i) ? ' · ' + esc(abKeyLabel(i)) : ''}</h4><input type="search" placeholder="Search spells, abilities, items…" aria-label="Search" autocomplete="off"><div class="abl"></div><div class="abset"><button type="button" data-x="clear">Clear slot</button>${ABX.el.classList.contains('tight') ? '<button type="button" data-x="cfg">Bar settings</button>' : ''}<button type="button" data-x="close">Close</button></div>`;
  document.body.appendChild(m); ABX.pickEl = m; const list = m.querySelector('.abl'), inp = m.querySelector('input');
  const draw = () => { const q = inp.value.trim().toLowerCase(); let g = '', h = ''; for (const c of all) { if (q && !(c.n.toLowerCase().includes(q) || c.g.toLowerCase().includes(q))) continue; if (c.g !== g) { g = c.g; h += `<div class="gh">${g}</div>`; } h += `<button type="button" data-k="${c.k}" data-id="${esc(c.id)}"${c.ref ? ` data-ref="${esc(c.ref)}"` : ''}>${esc(c.n)}<small>${esc(c.s)}</small></button>`; } list.innerHTML = h || '<div class="gh">Nothing matches</div>'; };
  draw(); inp.addEventListener('input', draw);
  m.addEventListener('click', e => { if (ABX.held) return;   /* the finger that opened the chooser is only now lifting, and on a low screen the chooser lies under it */
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.x === 'close') return abPickClose(); if (b.dataset.x === 'cfg') return abSettings(); if (b.dataset.x === 'clear') { abSet(i, null); return abPickClose(); } if (b.dataset.k) { abSet(i, { k: b.dataset.k, id: b.dataset.id, ref: b.dataset.ref }); abPickClose(); } });
  m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); abPickClose(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const bs = [...m.querySelectorAll('.abl button')]; if (!bs.length) return; const at = bs.indexOf(document.activeElement); bs[(at + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); e.preventDefault(); } });
  const r = ABX.slots[i].getBoundingClientRect(), w = Math.min(300, (VW || innerWidth) * .92); m.style.left = Math.max(4, Math.min((VW || innerWidth) - w - 4, r.left + r.width / 2 - w / 2)) + 'px'; m.style.bottom = Math.max(4, Math.min((VH || innerHeight) - r.top + 8, (VH || innerHeight) - m.offsetHeight - 8)) + 'px';   // over the slot, but never off the top: a phone held sideways lost its title there
  inp.focus(); abApplyLayout();
}
function abSettings() {
  abPickClose(); abTipHide(); const p = abPref(), xp = abXPref(), n = ABX.setBar; ABX.pickSlot = -2; const m = document.createElement('div'); m.id = 'abmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Action bar settings');
  const B = (x, label, extra) => `<button type="button" data-x="${x}"${extra || ''}>${label}</button>`, pct = v => Math.round(v * 100) + '%';
  let h = '<h4>Action bars</h4><div class="abset abbars" role="tablist" aria-label="Which bar">';
  for (let b = 0; b < HOTBAR_BARS; b++) h += `<button type="button" role="tab" data-x="bar" data-b="${b}" aria-selected="${b === n}">Bar ${b + 1}${b && xp[b - 1].on ? ' ✓' : ''}</button>`;
  h += '</div>';
  if (!n) h += `<p class="abv">Bar 1 · the main bar · keys 1 to =</p><div class="abset">${B('smaller', 'Smaller')}${B('bigger', 'Bigger · ' + pct(p.scale))}</div><div class="abset">${B('gap-', 'Less spacing')}${B('gap+', 'More spacing · ' + p.gap + ' px')}</div><div class="abset">${B('lock', p.lock ? 'Unlock layout' : 'Lock layout', ` aria-pressed="${p.lock}"`)}${B('hide', p.hideEmpty ? 'Show empty slots' : 'Hide empty slots', ` aria-pressed="${p.hideEmpty}"`)}</div><div class="abset">${B('compact', p.compact ? 'Normal size slots' : 'Compact slots', ` aria-pressed="${p.compact}"`)}${B('reset', 'Reset position')}</div>`;
  else { const q = xp[n - 1];
    h += `<p class="abv">Bar ${n + 1} · slots ${n * HOTBAR_SLOTS + 1} to ${(n + 1) * HOTBAR_SLOTS} · no keys until you bind them</p><div class="abset">${B('on', q.on ? 'Shown' : 'Hidden', ` aria-pressed="${q.on}"`)}${B('reset', 'Reset position')}</div>`;
    h += `<div class="abset">${B('oh', 'Horizontal', ` aria-pressed="${q.o === 'h'}"`)}${B('ov', 'Vertical', ` aria-pressed="${q.o === 'v'}"`)}</div><div class="abset">${B('smaller', 'Smaller')}${B('bigger', 'Bigger · ' + pct(q.scale))}</div><div class="abset">${B('gap-', 'Less spacing')}${B('gap+', 'More spacing · ' + q.gap + ' px')}</div>`;
    if (abPhone()) h += '<p class="note" style="font-size:11px;margin:6px 0 0;color:#ffb070">A phone held sideways shows only the main bar; the other bars come back on a bigger screen.</p>'; }
  h += `<div class="abset">${B('move', ABX.move ? 'Done moving' : 'Move bars', ` aria-pressed="${ABX.move}"`)}${B('close', 'Close')}</div><p class="note" style="font-size:11px;margin:8px 0 0;color:#a8977a">Layout is saved on this device for this character. What is in the slots follows your character online. Bind keys with Quick Bind or in Options, Keys.</p>`;
  m.innerHTML = h; document.body.appendChild(m); ABX.pickEl = m;
  m.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const x = b.dataset.x;
    if (x === 'close') return abPickClose();
    if (x === 'bar') { ABX.setBar = +b.dataset.b; abSettings(); abLayoutX(); return; }
    if (x === 'move') { abPickClose(); abMove(!ABX.move); return; }
    const t = n ? xp[n - 1] : p, step = (list, v, d) => list[Math.max(0, Math.min(list.length - 1, list.indexOf(v) + d))];
    if (x === 'smaller' || x === 'bigger') t.scale = step(AB_SCALES, t.scale, x === 'bigger' ? 1 : -1);
    else if (x === 'gap-' || x === 'gap+') t.gap = step(AB_GAPS, t.gap, x === 'gap+' ? 1 : -1);
    else if (x === 'reset') { if (n) { t.x = t.y = null; } else { p.dx = 0; p.dy = 0; p.scale = 1; } }
    else if (!n && x === 'lock') p.lock = !p.lock; else if (!n && x === 'hide') p.hideEmpty = !p.hideEmpty; else if (!n && x === 'compact') p.compact = !p.compact;
    else if (n && x === 'on') t.on = !t.on; else if (n && (x === 'oh' || x === 'ov')) { const o = x === 'oh' ? 'h' : 'v'; if (t.o !== o) { t.o = o; t.x = t.y = null; } }
    if (n) abXSave(); else abSavePref(); ABX.sig.fill(null); abRefresh(); abSettings(); });
  m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); abPickClose(); } });
  const cf = ABX.el.querySelector('.cfg'), r = (cf.offsetWidth ? cf : ABX.el).getBoundingClientRect(), w = Math.min(300, (VW || innerWidth) * .92); m.style.left = Math.max(4, Math.min((VW || innerWidth) - w - 4, r.right - w)) + 'px'; m.style.bottom = Math.max(4, Math.min((VH || innerHeight) - r.top + 8, (VH || innerHeight) - m.offsetHeight - 8)) + 'px';
  const f = m.querySelector('[aria-selected=true]') || m.querySelector('button'); f.focus(); abLayoutX();
}
/* the folded phone bar shows six slots at a time: the page with a slot that is waiting (pending, being picked) comes forward */
function abPageShow() {
  const el = ABX.el; if (!el) return; const want = ABX.pend >= 0 ? ABX.pend : ABX.pickSlot >= 0 ? ABX.pickSlot : -1;
  if (want >= 0) ABX.page = want >= 6 ? 1 : 0;
  ABX.slots.forEach((b, i) => b.classList.toggle('pgoff', i < HOTBAR_SLOTS && (i >= 6 ? 1 : 0) !== ABX.page));   // the folded phone bar: the main bar's two pages
  const f = el.querySelector('.flip'); if (f) { const t = ABX.page ? '1–6' : '7–12'; if (f.textContent !== t) { f.textContent = t; f.setAttribute('aria-label', 'Show slots ' + (ABX.page ? '1 to 6' : '7 to 12')); } }
}
/* ---------- input ---------- */
function abWire(el) {
  el.addEventListener('click', e => {
    if (performance.now() < ABX.kill || ABX.held || e.target.closest('.abmv')) { e.preventDefault(); return; }   // held: the finger of a long press lifting, however long it stayed
    if (e.target.closest('.cfg')) return abSettings();
    if (e.target.closest('.flip')) { ABX.page = ABX.page ? 0 : 1; abPageShow(); return; }
    const b = e.target.closest('.abs'); if (!b) return; const i = +b.dataset.i;
    if (!P.hotbar[i]) return abPick(i);   // an empty slot: choose what goes in it
    abPickClose(); ABX.pend = i; inputRun('slot:' + (i + 1), 'bar'); refreshHud();
  });
  el.addEventListener('contextmenu', e => { const b = e.target.closest('.abs'); e.preventDefault(); if (b) abPick(+b.dataset.i); });
  el.addEventListener('pointerover', e => { const b = e.target.closest('.abs'); if (b && e.pointerType === 'mouse') abTip(+b.dataset.i); });
  el.addEventListener('pointerout', e => { if (e.target.closest('.abs')) abTipHide(); });
  el.addEventListener('focusin', e => { const b = e.target.closest('.abs'); if (b && b.matches(':focus-visible')) abTip(+b.dataset.i); }); el.addEventListener('focusout', () => { if (!el.querySelector('.abs:hover')) abTipHide(); });   // a click gives the focus back to the game; the slot under the pointer keeps its tip
  /* touch: a long press opens the picker (the tap that follows is swallowed); a drag of more than a few pixels moves the shortcut (swap with
     another slot, or drop it outside the bar to clear it) and never also fires the slot. Pointer events, because touch never starts a mouse drag. */
  let lp = null, tp = null; const ghostDrop = e => { const g = document.elementFromPoint(e.clientX, e.clientY); return g && g.closest && g.closest('#abar .abs, .abx .abs'); };
  const tpEnd = () => { clearTimeout(lp); lp = null; if (tp && tp.ghost) tp.ghost.remove(); if (tp) { ABX.slots.forEach(x => x.classList.remove('drop', 'srcdrag')); } ABX.drag = -1; tp = null; };
  el.addEventListener('pointerdown', e => { const b = e.target.closest('.abs'); if (!b || e.pointerType === 'mouse') return; tpEnd(); tp = { id: e.pointerId, i: +b.dataset.i, x: e.clientX, y: e.clientY, drag: false, ghost: null }; lp = setTimeout(() => { lp = null; if (tp && !tp.drag) { ABX.kill = performance.now() + 500; const i = tp.i; tp = null; abPick(i); ABX.held = true; } }, 450); });
  el.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || !tp || e.pointerId !== tp.id) return;
    if (!tp.drag) { if (Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10) return; clearTimeout(lp); lp = null;
      if (abPref().lock || !P.hotbar[tp.i]) { tp = null; return; }   // a locked bar, or an empty slot: a drag is just a wobble
      tp.drag = true; ABX.drag = tp.i; abTipHide(); const src = ABX.slots[tp.i]; try { src.setPointerCapture(e.pointerId); } catch (_) { }
      const g = document.createElement('div'); g.id = 'abghost'; g.innerHTML = src.querySelector('.abi').outerHTML; document.body.appendChild(g); tp.ghost = g; src.classList.add('srcdrag'); }
    tp.ghost.style.left = e.clientX + 'px'; tp.ghost.style.top = e.clientY + 'px';
    const over = ghostDrop(e); ABX.slots.forEach(x => x.classList.toggle('drop', x === over && +x.dataset.i !== tp.i));
  });
  const tpUp = e => { if (e.pointerType === 'mouse' || !tp || e.pointerId !== tp.id) return;
    if (tp.drag) { ABX.kill = performance.now() + 500; const from = tp.i, over = e.type === 'pointerup' ? ghostDrop(e) : null, r = el.getBoundingClientRect();
      tpEnd(); if (over && +over.dataset.i !== from) abSwap(from, +over.dataset.i);
      else if (!over && e.type === 'pointerup' && (e.clientX < r.left - 14 || e.clientX > r.right + 14 || e.clientY < r.top - 14 || e.clientY > r.bottom + 14)) { abSet(from, null); log(abSlotName(from) + ' cleared.'); } }
    else tpEnd(); };
  el.addEventListener('pointerup', tpUp); el.addEventListener('pointercancel', tpUp);
  el.addEventListener('click', e => { const t = e.target.closest('.abtg button'); if (!t) return; e.preventDefault(); inputRun(t.dataset.tg, 'touch'); refreshHud(); });
  /* drag: slot to slot swaps; out of the bar clears; a spell sign from the spellbook or an item from the backpack sets (never moves) */
  el.addEventListener('dragstart', e => { const b = e.target.closest('.abs'); if (!b || abPref().lock || !P.hotbar[+b.dataset.i]) { e.preventDefault(); return; } ABX.drag = +b.dataset.i; abTipHide(); e.dataTransfer.setData('text/x-shardfall-slot', String(ABX.drag)); e.dataTransfer.effectAllowed = 'move'; b.classList.add('srcdrag'); });
  el.addEventListener('dragend', e => { const b = e.target.closest('.abs'); if (b) b.classList.remove('srcdrag'); const from = ABX.drag; ABX.drag = -1; if (from >= 0 && e.dataTransfer.dropEffect === 'none' && !abPref().lock) { const r = el.getBoundingClientRect(); if (e.clientX < r.left - 6 || e.clientX > r.right + 6 || e.clientY < r.top - 6 || e.clientY > r.bottom + 6) { abSet(from, null); log(abSlotName(from) + ' cleared.'); } } });
  el.addEventListener('dragover', e => { const b = e.target.closest('.abs'); if (!b) return; const t = [...e.dataTransfer.types]; if (t.includes('text/x-shardfall-slot') ? !abPref().lock : t.includes('text/x-shardfall-spell')) { e.preventDefault(); b.classList.add('drop'); } });
  el.addEventListener('dragleave', e => { const b = e.target.closest('.abs'); if (b) b.classList.remove('drop'); });
  el.addEventListener('drop', e => { const b = e.target.closest('.abs'); if (!b) return; b.classList.remove('drop'); const i = +b.dataset.i, dt = e.dataTransfer;
    const from = dt.getData('text/x-shardfall-slot'), sp = dt.getData('text/x-shardfall-spell');
    if (from !== '' && !abPref().lock) { e.preventDefault(); abSwap(+from, i); }
    else if (sp && MG.SPELL[sp]) { e.preventDefault(); abSet(i, { k: 'spell', id: sp }); log(MG.SPELL[sp].n + ' is on ' + abSlotName(i).toLowerCase() + '.'); } });
  /* moving the bar by its grip (unless the layout is locked) */
  const grip = el.querySelector('.grip'); let mv = null;
  if (grip) {
  grip.addEventListener('pointerdown', e => { if (abPref().lock) return; e.preventDefault(); grip.setPointerCapture(e.pointerId); const p = abPref(); mv = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: p.dx, dy: p.dy }; });
  grip.addEventListener('pointermove', e => { if (!mv || e.pointerId !== mv.id) return; const p = abPref(); p.dx = mv.dx + e.clientX - mv.x; p.dy = mv.dy + e.clientY - mv.y; abApplyLayout(); });
  const end = e => { if (!mv || e.pointerId !== mv.id) return; mv = null; abSavePref(); }; grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  }
  /* Move bars: the cover over a bar drags the whole bar (the main bar keeps its centre offset, the others their top-left corner) */
  const cov = el.querySelector('.abmv'); let cm = null;
  cov.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { cov.setPointerCapture(e.pointerId); } catch (_) { } const r = el.getBoundingClientRect(), p = abPref();
    cm = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: p.dx, dy: p.dy, l: r.left, t: r.top }; });
  cov.addEventListener('pointermove', e => { if (!cm || e.pointerId !== cm.id) return; const ddx = e.clientX - cm.x, ddy = e.clientY - cm.y;
    if (el === ABX.el) { const p = abPref(); p.dx = cm.dx + ddx; p.dy = cm.dy + ddy; } else { const q = abXPref()[+el.dataset.bar - 1]; q.x = cm.l + ddx; q.y = cm.t + ddy; }
    abApplyLayout(); });
  const cend = e => { if (!cm || e.pointerId !== cm.id) return; cm = null; if (el === ABX.el) abSavePref(); else { const q = abXPref()[+el.dataset.bar - 1], r = el.getBoundingClientRect(); q.x = Math.round(r.left); q.y = Math.round(r.top); abXSave(); } };
  cov.addEventListener('pointerup', cend); cov.addEventListener('pointercancel', cend);
  if (el !== ABX.el) return;   // what follows is once for the page
  document.addEventListener('pointerdown', e => { ABX.held = false; if (ABX.pickEl && !e.target.closest('#abmenu') && !e.target.closest('#abar, .abx')) abPickClose(); }, true);
  document.addEventListener('keydown', e => { if (ABX.move && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); abMove(false); } }, true);
  addEventListener('resize', () => { if (P) { ABX.sig.fill(null); abApplyLayout(); } });
}
ABX.kill = 0;
{ const base = refreshHud; refreshHud = function () { base(); try { abRefresh(); } catch (e) { console.error(e); } }; }
if (window.__SF) Object.assign(window.__SF, { ABX, abInfo, abSet, abPref, abRefresh, abXPref, abXSave, abMove, abSettings, abApplyLayout });   // tests/keys-smoke/actionbar.py
Object.assign(ACT, { abbars: () => { closePanel(); ABX.setBar = 1; abRefresh(); abSettings(); } });   // Options, Interface: Action bars
