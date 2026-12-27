/* ---------- weather (UOR-9a, docs/design/WEATHER_AND_DEEP_SEA.md) ----------
   The sky over you: rain, storms with lightning and thunder, fog, and now and then snow in the cold north. Which weather is where and
   when is shared/weather.js (SF_WEATHER), from the real clock and the place, so every page online shows the same sky (the server's
   wall clock comes in the welcome: wxSync). This file only draws and plays it:
     · a tint over the scene (grey under cloud and rain, darker in a storm, pale in fog, cool in snow); the pictures (wet ground,
       puddles, snow cover, wind in the plants, rain, snowflakes, fog, lightning) are src/weather-fx.js;
     · rain, wind and thunder made in code on the sound pack's ambience bus (no new audio files), quieter under a roof;
     · a line in the log when the weather turns where you stand.
   No weather in dungeon levels or upstairs (sealed pockets); under a roof there is no rain on screen.
   Options → Weather: Full / Light (fewer drops, no flashes: easier on phones and eyes) / Off (clear sky, silent).
   ?weather=rain|storm|fog|snow|cloud|clear forces it on this page (screenshots, tests). Hooks for the ambience system (PR #409):
   WX.here is the weather at you this frame ({ kind, i } or null). */
const WX = { off: 0, wind: .3, force: null, here: null, last: null, drops: [], flashUntil: 0, strikeAt: -1, said: '', saidAt: -99, snd: null, frame: 0 };
try { const q = new URLSearchParams(location.search).get('weather'); if (q && SF_WEATHER.KINDS.includes(q)) WX.force = q;
  /* automated browsers (test suites) get a clear sky unless they ask for weather: the real-clock sky must not tint pixel checks */
  else if (navigator.webdriver) WX.force = 'clear'; } catch (e) { }
function wxMode() { return SETTINGS.weather === 'off' || SETTINGS.weather === 'light' ? SETTINGS.weather : 'full'; }
const wxNowMs = () => Date.now() + WX.off;
/* online: the server's wall clock at welcome (src/online.js), so a page whose clock is wrong still shows the realm's weather */
function wxSync(serverMs) { if (Number.isFinite(serverMs)) WX.off = Math.max(-864e5, Math.min(864e5, serverMs - Date.now())); }
/* the weather at a tile (null in a sealed pocket) */
function wxAt(x, y) {
  if (levelAt(Math.floor(x), Math.floor(y))) return null;
  if (typeof STOREY_SEA !== 'undefined' && x >= STOREY_SEA.x0 && x <= STOREY_SEA.x1 && y >= STOREY_SEA.y0 && y <= STOREY_SEA.y1) return null;
  if (WX.force) return { kind: WX.force, i: WX.force === 'clear' ? 0 : 1, wind: .35, climate: SF_WEATHER.climateAt(x, y), cell: SF_WEATHER.cellOf(x, y), forced: true };
  return SF_WEATHER.at(wxNowMs(), x, y);
}
function wxHere() { if (!P) return null; const v = typeof storeyView === 'function' ? storeyView() : null; return v ? null : wxAt(P.x, P.y); }
const WX_TINT = { cloud: [52, 60, 76, .18], rain: [36, 46, 64, .2], storm: [18, 24, 40, .36], fog: [196, 202, 208, .12], snow: [214, 224, 242, .12] };
/* the drop pool: screen-space particles, reused */
function wxDrops(n, LW, LH) { const d = WX.drops; while (d.length < n) d.push({ x: Math.random() * LW, y: Math.random() * LH, v: .7 + Math.random() * .6, p: Math.random() * 6.28 }); return d; }
/* drawn by render() after the light, in the scene canvas's own pixels; the ground, the plants and the pictures themselves are
   src/weather-fx.js */
function wxDraw(g, LW, LH) {
  WX.frame++;
  const mode = wxMode(), w = mode === 'off' ? null : wxHere(); WX.here = w && w.i > .02 ? { kind: w.kind, i: w.i } : null; WX.wind = w ? w.wind : .3;
  wxStep(w, mode);
  const vp = viewPos(), over = mode === 'off' ? null : wxAt(vp.x, vp.y);   // upstairs nothing of it is drawn, but the rain is still on the roof
  if (over) wxNews(over); wxSound(over, mode);   // a dungeon has no weather, so none "clears" on the way down
  if (!w || insideBuild(P.x, P.y)) return;   // under a roof nothing of the weather is drawn over the room (its sound carries on, muffled)
  const i = w.i > .02 && w.kind !== 'clear' ? w.i : 0, t = WX_TINT[w.kind], light = mode === 'light';
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (t && i) { g.fillStyle = `rgba(${t[0]},${t[1]},${t[2]},${(t[3] * i).toFixed(3)})`; g.fillRect(0, 0, LW, LH); }
  if (!light) wxGleams(g, LW, LH);
  if (!i) { g.restore(); return; }
  if (w.kind === 'fog') wxFog(g, LW, LH, CAM.x, CAM.y, i, !light);
  const area = Math.min(2.2, LW * LH / (640 * 360));
  if (w.kind === 'rain' || w.kind === 'storm') wxRain(g, LW, LH, i, w.kind === 'storm', w.wind, area, light);
  else if (w.kind === 'snow') wxSnow(g, LW, LH, i, w.wind, area, light);
  if (w.kind === 'storm' && !light) {   // the flash and the bolt: everyone in this cell sees it at the same moment
    wxBlown(g, LW, LH, i, w.wind);
    const age = wxStrikeAge(P.x, P.y); if (age >= 0) wxStrike(g, LW, LH, age, wxNowMs() - age, false, true);
  }
  g.restore();
}
/* how long ago lightning struck (ms, -1 for none). A forced storm (?weather=storm) strikes on its own beat, for screenshots */
function wxStrikeAge(x, y) {
  if (!WX.force) return SF_WEATHER.lightning(wxNowMs(), x, y);
  const age = wxNowMs() % 7000; return age < 2600 ? age : -1;
}
/* a line in the log when the weather turns where you stand (not more than once a minute) */
function wxNews(w) {
  const k = w && w.i > .35 ? w.kind : 'clear'; if (k === WX.said) return; const was = WX.said; WX.said = k;
  if (!was || GT - WX.saidAt < 60) return; WX.saidAt = GT;
  const line = { rain: 'Rain begins to fall.', storm: 'A storm breaks overhead. Thunder rolls across the sky.', fog: 'A fog rolls in.', snow: 'Snow begins to fall.', cloud: 'Clouds gather overhead.', clear: was === 'fog' ? 'The fog lifts.' : was === 'cloud' ? 'The clouds part.' : 'The weather clears.' }[k];
  if (line) log(line, '#a8c4e0');
}
/* sound made in code on the ambience bus: a rain bed (filtered noise), wind (lower noise) in storms and snow, thunder after a flash */
function wxNoise(ctx) { const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let k = 0; k < n; k++) { const r = Math.random() * 2 - 1; l = (l + .02 * r) / 1.02; d[k] = r * .6 + l * 3; } return b; }
function wxSound(w, mode) {
  const vp = viewPos();
  if (typeof SFXA === 'undefined' || !SFXA.audioGraph) return; const gr = SFXA.audioGraph(); if (!gr || gr.ctx.state !== 'running') return;
  const ctx = gr.ctx; let S = WX.snd;
  if (!S) { const buf = wxNoise(ctx), bed = (type, f, q) => { const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), gn = ctx.createGain(); src.buffer = buf; src.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; gn.gain.value = 0; src.connect(fl); fl.connect(gn); gn.connect(gr.bus); src.start(ctx.currentTime + Math.random()); return gn; };
    const rec = SFXA.has('world.rainfall') ? ctx.createGain() : null; if (rec) { rec.gain.value = 0; rec.connect(gr.bus); SFXA.loopInto('world.rainfall', rec); }   // recorded rain; the filtered noise only where the take is missing
    const gale = SFXA.has('world.gale') ? ctx.createGain() : null; if (gale) { gale.gain.value = 0; gale.connect(gr.bus); SFXA.loopInto('world.gale', gale); }
    const roofed = ctx.createBiquadFilter(); roofed.type = 'lowpass'; roofed.frequency.value = 18000; roofed.connect(gr.bus);   // under a roof the rain is heard through it
    const drum = rec || bed('bandpass', 2600, .5); drum.disconnect(); drum.connect(roofed);
    S = WX.snd = { buf, rec: !!rec, roofed, rain: drum, wind: gale || bed('lowpass', 420, .7), gale: !!gale }; }
  const on = w && mode !== 'off' && w.i > .02, roof = on && !!(insideBuild(P.x, P.y) || storeyOf(P.x, P.y)), damp = roof ? .35 : 1, t = ctx.currentTime;
  const rain = on && (w.kind === 'rain' || w.kind === 'storm') ? (w.kind === 'storm' ? .34 : .22) * w.i * damp : 0;
  const wind = on ? ({ storm: .22, snow: .12, rain: .05 }[w.kind] || 0) * w.i * damp * (.55 + .9 * WXFX.gust) : 0;   // the same gusts that bend the trees
  if ((WX.frame & 7) === 0) { S.rain.gain.setTargetAtTime(rain * (S.rec ? 7 : 1), t, .8); S.wind.gain.setTargetAtTime(wind * (S.gale ? 10 : 1), t, .7); S.roofed.frequency.setTargetAtTime(roof ? 900 : 18000, t, .4); }
  if (!on || w.kind !== 'storm') return;
  const age = wxStrikeAge(vp.x, vp.y); if (age < 0 || age > 400) return;
  const at = wxNowMs() - age; if (at === WX.strikeAt) return; WX.strikeAt = at;
  const delay = .5 + SF_WEATHER.hash3(Math.floor(at / 1000), 7, 3) * 2.2;
  if (SFXA.has('world.thunder')) { SFXA.play('world.thunder', { amb: true, delay, gain: w.i * damp, prio: 2, late: 1 }); return; }
  const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), gn = ctx.createGain();
  src.buffer = S.buf; fl.type = 'lowpass'; fl.frequency.value = 260; gn.gain.value = 0; src.connect(fl); fl.connect(gn); gn.connect(gr.bus);
  const t0 = t + delay, peak = .9 * w.i * damp; gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(peak, t0 + .08); gn.gain.setTargetAtTime(peak * .5, t0 + .3, .4); gn.gain.setTargetAtTime(0, t0 + 1.2, .7);
  src.start(t0); src.stop(t0 + 4.5);
}
/* ---------- dark nights (SBX-13) ----------
   How dark the night is drawn, from Options → Nights: Classic (the old overlay, at most .62), Dark (the default: deeper, bluer
   nights, so lamps, fires, doorways and spells carry the scene) and Darkest. Only the picture: SIM.lightAt (creatures' senses,
   the server) is untouched. Night Sight still lifts most of it (lightNow scales the dark before this). The soft patch round your
   own character (src/living.js 'eye') thins the dark without clearing it, so there is no flat daylight disc round you at night.
   ?nights=classic|dark|darkest forces it on this page; automated browsers get Classic unless they ask (pixel checks). */
const NIGHTS = { mode: null };
try { const q = new URLSearchParams(location.search).get('nights'); if (q && ['classic', 'dark', 'darkest'].includes(q)) NIGHTS.mode = q; else if (navigator.webdriver) NIGHTS.mode = 'classic'; } catch (e) { }
function nightMode() { if (NIGHTS.mode) return NIGHTS.mode; const m = SETTINGS.nights; return m === 'classic' || m === 'darkest' ? m : 'dark'; }
/* hole: how much of the dark a lamp or fire lifts at its heart (1 would show the ground in daylight colours: a flat green patch on
   grass), glow: the warm light added over it, so lit ground reads as lamplight rather than as day */
const NIGHT_LOOK = { dark: { mul: 1.32, cap: .84, dun: .86, deep: .55, eye: [6, .5], hole: .78, glow: 1.5 }, darkest: { mul: 1.48, cap: .9, dun: .9, deep: .7, eye: [5.5, .42], hole: .72, glow: 1.6 } };
function nightLook(L) {
  const m = NIGHT_LOOK[nightMode()]; if (!m || !L || L.dark <= .02) return L;
  if (L.dungeon) return { dark: Math.min(m.dun, L.dark * m.dun / .8), col: L.col, dungeon: true };
  const dark = Math.min(m.cap, L.dark * m.mul), t = Math.max(0, Math.min(1, (L.dark - .3) / .32)) * m.deep;   // the deep blue only once dusk has gone
  return { dark, col: L.col.map((v, j) => Math.round(v + ([3, 5, 22][j] - v) * t)), period: L.period };
}
/* the patch round your own character: radius in tiles and how much of the dark it lifts at its heart */
function nightLamp() { const m = NIGHT_LOOK[nightMode()]; return m ? { hole: m.hole, glow: m.glow } : { hole: 1, glow: 1 }; }
function nightEye(sight) { const m = NIGHT_LOOK[nightMode()]; if (sight) return { r: 8, a: .9 }; return m ? { r: m.eye[0], a: m.eye[1] } : { r: 4.5, a: .85 }; }
/* Options → Weather */
function wxOptionRow(row, seg) { return dlOptionRow(row, seg) + row('Nights', seg('optnight', nightMode(), [['classic', 'Classic'], ['dark', 'Dark'], ['darkest', 'Darkest']]), 'How dark the night is drawn. Dark: lamps, fires, lit windows and spells carry the night. Classic: the old, lighter night (easier on a dim phone screen). Only the picture changes.') + row('Weather', seg('optwx', wxMode(), [['full', 'Full'], ['light', 'Light'], ['off', 'Off']]), 'Rain, storms, fog and northern snow, seen and heard: puddles, settled snow, wind in the trees and lightning. Light: fewer drops, still plants and no lightning flashes (easier on phones and eyes). Off: always clear and quiet. The weather is the same for everyone online.'); }
ACT.optwx = d => { SETTINGS.weather = d.v === 'off' || d.v === 'light' ? d.v : 'full'; saveSettings(); WX.drops.length = 0; renderPanel(); };
ACT.optlight = d => { SETTINGS.light = d.v === 'simple' ? 'simple' : 'full'; DAYL.force(null); saveSettings(); renderPanel(); };
ACT.optnight = d => { SETTINGS.nights = d.v === 'classic' || d.v === 'darkest' ? d.v : 'dark'; NIGHTS.mode = null; saveSettings(); renderPanel(); };
if (typeof OW_OPTIONS !== 'undefined') { OW_OPTIONS.add('optwx'); OW_OPTIONS.add('optnight'); OW_OPTIONS.add('optlight'); }   // online too: it stays on this device
window.__WX = { WX, wxAt, wxHere, wxSync, wxMode, now: wxNowMs, NIGHTS, nightMode, nightLook, nightEye, nightLamp };
