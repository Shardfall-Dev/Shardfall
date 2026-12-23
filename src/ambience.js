<script>
/* ================= AMBIENCE AND MOODS (v0.vNEXT): generated soundscapes and music, src/ambience.js =================
   The beds and one-shots play recorded takes from the sound pack; what is synthesised here (Web Audio) is the fallback where a take
   is missing, the frogs' and drips' variety, the moods and the danger layer.
   - BEDS: continuous layers (wind, surf, crickets, town murmur, inn chatter, dungeon drone) whose levels follow the place
     (SFXA.ambState(), set by the sound section of src/game.js) and the hour of day; levels move with a 1.5 s time constant,
     so walking from the quay to the road fades one into the other. A bed that stays silent for 25 s is switched off again.
   - SCATTER: sparse one-shots on the same bus (birds by day, owls and crickets by night, frogs in the marsh, drips and
     distant stone in dungeons, forge clangs near smithies, mug clinks and chatter in inns).
   - MOODS: a small generative score on the music bus (dungeon, night wilds, tavern lute) that replaces the recorded track
     where it fits, and a danger layer (combat sting + low pulse) that ducks the recorded track while a fight lasts.
   Both buses obey the Options sliders (SFXA.setVolume) and Mute; a hidden page suspends the whole context (audio.js).
   Nothing here touches the game's random streams: SFXA.rand only. */
(function () {
'use strict';
const A = window.SFXA; if (!A) return;
let ctx = null, ambOut = null, musOut = null, revIn = null, noise = null, moodOut = null, dangerOut = null;
const beds = {}, due = {};
let lastSt = null, ticker = null, mood = null, moodWant = null, dangerOn = false, stingAt = -99;
const R = () => A.rand(), rr = (a, b) => a + R() * (b - a), cl = (v, a, b) => Math.max(a, Math.min(b, v));

function init(c) {
  if (ctx) return; ctx = c; ambOut = A.ambBus; musOut = A.mixMusic;
  // a stereo hall for drips, owls, clangs and the dungeon moods: 2.2 s of decaying noise
  const len = Math.floor(ctx.sampleRate * 2.2), imp = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = imp.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  const conv = ctx.createConvolver(); conv.buffer = imp; revIn = ctx.createGain(); revIn.gain.value = 1;
  const revOut = ctx.createGain(); revOut.gain.value = .7; revIn.connect(conv); conv.connect(revOut); revOut.connect(ambOut);
  const nl = ctx.sampleRate * 4, nb = ctx.createBuffer(1, nl, ctx.sampleRate), nd = nb.getChannelData(0); let b0 = 0, b1 = 0;
  for (let i = 0; i < nl; i++) { const w = R() * 2 - 1; b0 = .98 * b0 + w * .2; b1 = .9 * b1 + w * .1; nd[i] = (b0 + b1) * .8; }   // soft, brownish noise
  noise = nb;
  moodOut = ctx.createGain(); moodOut.gain.value = 1; moodOut.connect(musOut);
  dangerOut = ctx.createGain(); dangerOut.gain.value = 0; dangerOut.connect(musOut);
  ticker = setInterval(tick, 250);
}
A.onUnlock(init);

/* ---------- little helpers ---------- */
let reg = null;   // while a bed or mood is being built, every source it starts is listed here so it can be stopped as one
const track = x => { if (reg) reg.push(x); return x; };
const stopAll = list => () => { for (const o of list) try { o.stop(); } catch (e) { } };
const nsrc = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, R() * 3.5); return track(s); };
const osc = (type, f, dest) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (dest) o.connect(dest); o.start(); return track(o); };
const gn = (v, dest) => { const g = ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; };
const filt = (type, f, q, dest) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q || .7; if (dest) x.connect(dest); return x; };
const lfo = (f, depth, param, type) => { const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.value = f; const g = gn(depth); o.connect(g); g.connect(param); o.start(); return track(o); };
function pan(dest, p) { if (!p || !ctx.createStereoPanner) return dest; const s = ctx.createStereoPanner(); s.pan.value = cl(p, -1, 1); s.connect(dest); return s; }
/* one enveloped note: kind 'pluck' (lute), 'bell', 'soft' (pad tone), 'hoot' */
function note(dest, t, f, dur, v, kind, rev) {
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); const sink = pan(dest, 0); g.connect(sink);
  if (rev) { const s = gn(rev, revIn); g.connect(s); }
  const parts = kind === 'bell' ? [[1, 1, 'sine'], [2.76, .35, 'sine'], [5.4, .12, 'sine']] : kind === 'pluck' ? [[1, 1, 'triangle'], [2, .25, 'sine']] : [[1, 1, 'sine'], [2, .12, 'sine']];
  const atk = kind === 'soft' ? .35 : .008;
  g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(.0001, t + atk + dur);
  for (const p of parts) { const o = ctx.createOscillator(); o.type = p[2]; o.frequency.value = f * p[0]; const pg = gn(p[1], g); o.connect(pg); o.start(t); o.stop(t + atk + dur + .1); }
}
const midi = n => 440 * Math.pow(2, (n - 69) / 12);

/* ---------- beds ---------- */
const recorded = (ev, made) => out => A.has(ev) && A.loopInto(ev, out) || made(out);   // a recording where the pack has one, else the generated layer
const BED = {
  wind(out) {
    const n = nsrc(), bp = filt('bandpass', 420, .6, null), a = gn(0); n.connect(bp); bp.connect(a); a.connect(out);
    const m = gn(.5); lfo(.083, .35, a.gain); lfo(.05, 160, bp.frequency); a.gain.value = .5; return { stop() { n.stop(); } };
  },
  surf(out) {
    const n = nsrc(), lp = filt('lowpass', 850, .5), a = gn(.5); n.connect(lp); lp.connect(a); a.connect(out); lfo(.115, .42, a.gain);
    const n2 = nsrc(), hp = filt('highpass', 2400, .4), a2 = gn(.12); n2.connect(hp); hp.connect(a2); a2.connect(out); lfo(.115, .1, a2.gain);   // the hiss of the wash
    return { stop() { n.stop(); n2.stop(); } };
  },
  crickets(out) {
    const ends = [];
    for (const [f, r, g0] of [[4350, 6.4, .5], [4800, 7.6, .35]]) {
      const o = osc('sine', f, null), a1 = gn(.5), a2 = gn(.5), b = gn(g0); o.connect(a1); a1.connect(a2); a2.connect(b); b.connect(out);
      ends.push(o, lfo(r, .5, a1.gain, 'square'), lfo(.31 + R() * .2, .5, a2.gain, 'square'));
    }
    return { stop() { ends.forEach(o => { try { o.stop(); } catch (e) { } }); } };
  },
  murmur(out) {   // a market or street: a crowd far enough away that no word is heard
    const n = nsrc(), bp = filt('bandpass', 520, 1.1), a = gn(.5); n.connect(bp); bp.connect(a); a.connect(out); lfo(.37, .3, a.gain); lfo(.91, .12, a.gain);
    const n2 = nsrc(), bp2 = filt('bandpass', 1250, 1.8), a2 = gn(.15); n2.connect(bp2); bp2.connect(a2); a2.connect(out); lfo(3.1, .12, a2.gain); lfo(4.7, .07, a2.gain);
    return { stop() { n.stop(); n2.stop(); } };
  },
  inn(out) {      // a room of people talking: warmer and closer than the street
    const n = nsrc(), bp = filt('bandpass', 380, 1.4), lp = filt('lowpass', 1100, .5), a = gn(.5); n.connect(bp); bp.connect(lp); lp.connect(a); a.connect(out);
    lfo(2.3, .18, a.gain); lfo(3.7, .14, a.gain); lfo(5.3, .09, a.gain); lfo(.21, .2, a.gain);
    return { stop() { n.stop(); } };
  },
  drone(out) {    // the weight of rock overhead
    const lp = filt('lowpass', 240, .8, out), a = gn(.5, lp);
    const o = [osc('sawtooth', 55, a), osc('sawtooth', 55.35, a), osc('sine', 110, gn(.5, lp)), osc('sine', 82.4, gn(.25, lp))];
    lfo(.043, 90, lp.frequency); lfo(.071, .2, a.gain);
    const w = nsrc(), wf = filt('bandpass', 180, 2, gn(.12, out)); w.connect(wf);   // a draught somewhere
    return { stop() { o.forEach(x => x.stop()); w.stop(); } };
  }
};
BED.surf = recorded('world.shore', BED.surf); BED.crickets = recorded('world.crickets', BED.crickets); BED.wind = recorded('world.windbed', BED.wind); BED.inn = recorded('world.crowd', BED.inn); BED.drone = recorded('world.cavern', BED.drone);
const crowdFar = BED.murmur; BED.murmur = out => A.has('world.crowd') && A.loopInto('world.crowd', filt('lowpass', 850, .5, out)) || crowdFar(out);   // the same crowd heard from down the street
BED.birds = out => A.loopInto('world.birds', out) || { stop() { } }; BED.breeze = out => A.loopInto('world.breeze', out) || { stop() { } };
const BED_GAIN = { birds: 1.6, breeze: 1, wind: A.has('world.windbed') ? 1.8 : .2, surf: A.has('world.shore') ? 2.6 : .26, crickets: A.has('world.crickets') ? .6 : .03, murmur: A.has('world.crowd') ? 1.1 : .13, inn: A.has('world.crowd') ? 1.5 : .22, drone: A.has('world.cavern') ? 3 : .2 };
function bedLevel(name, v, st) {
  let b = beds[name];
  if (!b) { if (v < .01 || !ctx) return; const out = gn(0, ambOut); reg = []; const made = BED[name](out), own = made.stop, all = stopAll(reg); made.stop = () => { all(); own(); }; reg = null; b = beds[name] = Object.assign(made, { out, quiet: 0 }); }
  const t = ctx.currentTime; b.out.gain.setTargetAtTime(v * BED_GAIN[name], t, 1.5);
  if (v < .01) { b.quiet += .25; if (b.quiet > 25) { b.stop(); try { b.out.disconnect(); } catch (e) { } delete beds[name]; } } else b.quiet = 0;
}

/* ---------- scattered one-shots ---------- */
const when = (k, lo, hi) => { const t = performance.now() / 1000; if (t < (due[k] || 0)) return false; due[k] = t + rr(lo, hi); return true; };
function bird(v) {
  const dest = pan(ambOut, rr(-.8, .8)), t0 = ctx.currentTime + .02, f0 = rr(2100, 3900), n = 2 + Math.floor(R() * 4), up = R() < .5;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * rr(.07, .12), o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(f0 * (up ? 1 : 1.25), t); o.frequency.exponentialRampToValueAtTime(f0 * (up ? 1.3 : .9), t + .07);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .08); o.connect(g); g.connect(dest); o.start(t); o.stop(t + .1);
  }
}
function owl(v) {
  if (A.has('world.owl')) return A.play('world.owl', { amb: true, gain: v * 20, pan: rr(-.7, .7) });
  const t = ctx.currentTime + .05, dest = pan(ambOut, rr(-.7, .7));
  for (const [dt, f] of [[0, 400], [.42, 340]]) { note(dest, t + dt, f, .32, v, 'soft', .9); }
}
function frog(v) {
  if (A.has('world.frog')) return A.play('world.frog', { amb: true, gain: v * 14, pan: rr(-.9, .9), rate: rr(.85, 1.1) });
  const base = ctx.currentTime + .03, dest = pan(ambOut, rr(-.9, .9)), n = 2 + Math.floor(R() * 4), f = rr(120, 190);
  for (let i = 0; i < n; i++) {
    const t = base + i * .17, o = ctx.createOscillator(), g = ctx.createGain(), lp = filt('lowpass', 700, 1);
    o.type = 'square'; o.frequency.setValueAtTime(f * 1.3, t); o.frequency.exponentialRampToValueAtTime(f, t + .09); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + .12);
    o.connect(lp); lp.connect(g); g.connect(dest); o.start(t); o.stop(t + .15);
  }
}
function drip(v) {
  const t = ctx.currentTime + .02, dest = pan(ambOut, rr(-.9, .9)), o = ctx.createOscillator(), g = ctx.createGain(), s = gn(1.8, revIn), f = rr(1500, 2600);
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .6, t + .12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
  o.connect(g); g.connect(dest); g.connect(s); o.start(t); o.stop(t + .3);
}
function stoneEcho(v) {   // a block settling a long way off
  if (A.has('world.rockfall')) return A.play('world.rockfall', { amb: true, gain: v * 2, pan: rr(-.6, .6), rate: rr(.8, 1) });
  const t = ctx.currentTime + .05, o = ctx.createOscillator(), g = ctx.createGain(), lp = filt('lowpass', 260, 1), s = gn(2.4, revIn);
  o.type = 'triangle'; o.frequency.setValueAtTime(rr(60, 90), t); o.frequency.exponentialRampToValueAtTime(34, t + .6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 1.1);
  o.connect(lp); lp.connect(g); g.connect(ambOut); g.connect(s); o.start(t); o.stop(t + 1.3);
}
function clang(v, p) {   // a hammer on an anvil: one metallic strike
  if (A.has('world.smithy')) return A.play('world.smithy', { amb: true, gain: v * 2, pan: p });
  const t = ctx.currentTime + .02, dest = pan(ambOut, p), base = rr(520, 880), s = gn(.5, revIn), g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .55); g.connect(dest); g.connect(s);
  for (const [m, a] of [[1, 1], [2.76, .6], [5.4, .35], [8.93, .18]]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = base * m; const pg = gn(a / (m > 2 ? 1.6 : 1), g); o.connect(pg); o.start(t); o.stop(t + .6); }
}
function clink(v) {
  if (A.has('world.clink')) return A.play('world.clink', { amb: true, gain: v * 20, pan: rr(-.5, .5), rate: rr(.9, 1.1) });
  const t = ctx.currentTime + .02, g = ctx.createGain(), dest = pan(ambOut, rr(-.5, .5)), f = rr(2400, 3300);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .16); g.connect(dest);
  for (const m of [1, 1.51]) { const o = ctx.createOscillator(); o.frequency.value = f * m; o.connect(g); o.start(t); o.stop(t + .2); }
}

/* ---------- the place → levels ---------- */
function tick() {
  if (!ctx || ctx.state !== 'running' || document.hidden) return;
  let st = null; try { st = A.ambState && A.ambState(); } catch (e) { st = null; }
  lastSt = st;
  const none = !st || A.muted;
  const night = !!st && (st.hour >= 21 || st.hour < 5), dusk = !!st && st.hour >= 18 && st.hour < 21, day = !!st && !night && !dusk;
  const dun = st && st.dungeon, out = !!st && !dun && !st.inside, town = !!st && st.town && out, wild = out && !st.town;
  const L = { birds: 0, breeze: 0, wind: 0, surf: 0, crickets: 0, murmur: 0, inn: 0, drone: 0 };
  if (!none) {
    if (dun) { L.drone = .55 + .12 * cl((st.depth || 1) - 1, 0, 3); L.wind = .1; }
    else if (st.inside) { L.inn = st.inside === 'inn' ? (night ? .8 : .6) : 0; L.murmur = st.inside === 'inn' ? 0 : .08; L.wind = .05; }
    else {
      L.wind = (st.windy ? .75 : town ? .15 : .35) * (night ? 1.25 : 1);
      L.surf = cl(st.water * 2.4, 0, 1);
      if (town) L.murmur = day ? .85 : dusk ? .6 : .12;
      if (day && !st.ghost && st.water < .5) L.birds = st.forest ? 1 : wild ? .7 : .35;
      if (st.forest) L.breeze = .8;   // wind in the leaves
      if (night && !st.ghost) L.crickets = (wild ? .9 : town ? .45 : .6) * (st.water > .5 ? .5 : 1);
      if (st.marsh > .2) L.crickets *= .7;
    }
    if (st.ghost) for (const k in L) L[k] *= .5;
  }
  for (const k in BED) bedLevel(k, L[k], st);
  if (none) { setMood(null); setDanger(false); return; }
  /* scatter */
  const sp = A.volume('amb') > 0;
  if (sp) {
    if (wild && day && !A.has('world.birds') && when('bird', st.forest ? 2 : 4, st.forest ? 7 : 12)) bird(.045);
    if (town && day && !A.has('world.birds') && when('tbird', 9, 22)) bird(.025);
    if (out && dusk && when('dbird', 6, 16)) bird(.03);
    if (wild && night && when('owl', 16, 46)) owl(.05);
    if (st.marsh > .2 && (night || dusk) && when('frog', 3, 9)) frog(.05);
    if (dun) { if (when('drip', 1.4, 5.5)) drip(.055); if (when('echo', 22, 55)) stoneEcho(.2); }
    if (st.forge && out && !night) {
      const f = st.forge, lvl = Math.pow(cl(1 - f.d / 24, 0, 1), 1.4) * .22, p = cl(f.dx / 18, -1, 1);
      if (lvl > .01 && when('clang', 5, 12)) { const n = A.has('world.smithy') ? 1 : 2 + Math.floor(R() * 3);   // the recorded take holds three strokes
        for (let i = 0; i < n; i++) setTimeout(() => { if (ctx && ctx.state === 'running') clang(lvl, p); }, i * rr(430, 620)); }
    }
    if (st.inside === 'inn' && when('clink', 2.5, 8)) clink(.03);
  }
  /* music: which mood replaces the recorded track here */
  let want = null;
  if (!st.ghost && !A.scoreOn) {   // the recorded second score (game.js scoreList) replaces the synthesised moods when it is loaded
    if (dun && st.dg !== 'bell') want = 'dungeon';
    else if (st.inside === 'inn') want = 'tavern';
    else if (wild && night) want = 'night';
  }
  setMood(want, st);
  setDanger(!!st.combat && !st.ghost);
}

/* ---------- moods: a small generative score ---------- */
const MOODS = {
  dungeon: {
    build(st) {
      const out = gn(0, moodOut), seed = String(st.dg || 'x').split('').reduce((a, c) => a + c.charCodeAt(0), 0), root = [55, 49, 61.74, 58.27, 51.91][seed % 5];
      const lp = filt('lowpass', 420, .7, out), o = [osc('sine', root, gn(.5, lp)), osc('triangle', root * 1.5 * 1.004, gn(.18, lp)), osc('sine', root * 2, gn(.12, lp))];
      lfo(.06, .1, out.gain); lfo(.037, 120, lp.frequency);
      return { out, root, lvl: .5, nodes: o, next: 0, swell: 0, scale: [0, 1, 3, 5, 7, 8, 10] };
    },
    step(m, now) {
      if (now < m.next) return; m.next = now + rr(3, 9);
      const deg = m.scale[Math.floor(R() * m.scale.length)] + 12 * (1 + Math.floor(R() * 2)), f = m.root * Math.pow(2, deg / 12);
      note(m.out, now + .05, f, rr(2.5, 4.5), .05, 'bell', 1.2); if (R() < .3) note(m.out, now + .4, f * 1.5, 3, .03, 'bell', 1.2);
      if (now > m.swell && R() < .2) { m.swell = now + rr(30, 60); const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = m.root * 1.4142 * 2; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(.05, now + 3.5); g.gain.linearRampToValueAtTime(0, now + 8); o.connect(g); g.connect(m.out); o.start(now); o.stop(now + 8.2); }
    }
  },
  night: {
    build() {
      const out = gn(0, moodOut), lp = filt('lowpass', 900, .5, out), chords = [[50, 57, 62], [46, 53, 62], [48, 55, 64], [45, 57, 60]];
      const o = [0, 1, 2].map(i => osc('sine', midi(chords[0][i]), gn(.5 - i * .1, lp)));
      lfo(.045, .15, out.gain); return { out, o, chords, ci: 0, next: 0, chordAt: 0, pent: [62, 65, 67, 69, 72, 74], nodes: o };
    },
    step(m, now) {
      if (now > m.chordAt) { m.chordAt = now + 13; m.ci = (m.ci + 1) % m.chords.length; m.o.forEach((o, i) => o.frequency.setTargetAtTime(midi(m.chords[m.ci][i]), now, 2.5)); }
      if (now < m.next) return; m.next = now + rr(4, 10);
      note(m.out, now + .05, midi(m.pent[Math.floor(R() * m.pent.length)]), 3.5, .05, 'bell', 1.4);
    }
  },
  tavern: {   // a lute jig in D dorian, six eighths to the bar; every bar is chosen afresh, so it never repeats exactly
    build() { const out = gn(0, moodOut); return { out, bar: 0, deg: 4, t: 0, scale: [0, 2, 3, 5, 7, 9, 10], nodes: [] }; },
    step(m, now) {
      if (!m.t) m.t = now + .1; const e = .19;
      while (m.t < now + 1.2) {
        const bar = m.bar++, motif = [[0, 1, 2, 3, 4, 5], [0, 2, 3, 3, 5, 6], [0, 0, 2, 3, 4, 4], [0, 1, 3, 4, 5, 5]][Math.floor(R() * 4)];
        for (let i = 0; i < 6; i++) {
          const t = m.t + i * e; if (R() < .12 && i % 3) continue;
          m.deg = cl(m.deg + (R() < .5 ? -1 : 1) * (R() < .3 ? 2 : 1), 2, 11); const d = m.deg, f = midi(50 + m.scale[d % 7] + 12 * Math.floor(d / 7));
          note(m.out, t, f, i % 3 ? .35 : .7, i % 3 ? .06 : .09, 'pluck', .25);
          if (i === 0 || i === 3) note(m.out, t, midi(i ? 45 : 38), .6, .09, 'pluck', .15);
        }
        m.t += 6 * e; if (m.bar % 4 === 0) m.deg = 4 + Math.floor(R() * 3);
      }
    }
  }
};
function setMood(id, st) {
  if (id === moodWant) return; moodWant = id; A.moodActive = !!id;
  const t = ctx.currentTime;
  if (mood) { const m = mood; m.out.gain.cancelScheduledValues(t); m.out.gain.setTargetAtTime(0, t, 1.1); setTimeout(() => { for (const o of m.nodes || []) try { o.stop(); } catch (e) { } try { m.out.disconnect(); } catch (e) { } }, 5000); mood = null; }
  if (id && MOODS[id]) { reg = []; const m = Object.assign({ id }, MOODS[id].build(st || {})); m.nodes = reg; reg = null; m.def = MOODS[id]; m.out.gain.setTargetAtTime(m.lvl || .8, t, 1.2); mood = m; }
}
setInterval(() => { if (mood && ctx && ctx.state === 'running' && !document.hidden) { try { mood.def.step(mood, ctx.currentTime); } catch (e) { console.warn('mood', e); } } }, 200);

/* ---------- danger: a sting when a fight starts, a low pulse while it lasts ---------- */
let pulse = null, pulseT = 0;
function sting() {
  const t = ctx.currentTime + .02, g = ctx.createGain(), lp = filt('lowpass', 1500, 1, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + 1.5); g.connect(dangerOut);
  lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(260, t + 1.2);
  for (const f of [110, 164.8, 220, 233.1]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + 1.6); }
  const b = ctx.createOscillator(), bg = ctx.createGain(); b.frequency.setValueAtTime(70, t); b.frequency.exponentialRampToValueAtTime(34, t + .5); bg.gain.setValueAtTime(.4, t); bg.gain.exponentialRampToValueAtTime(.0001, t + .7); b.connect(bg); bg.connect(dangerOut); b.start(t); b.stop(t + .8);
}
function setDanger(on) {
  if (on === dangerOn) { if (on && !A.scoreOn && ctx.currentTime > pulseT) beat(); return; }
  dangerOn = on; const t = ctx.currentTime;
  dangerOut.gain.cancelScheduledValues(t); dangerOut.gain.setTargetAtTime(on ? 1 : 0, t, on ? .15 : 1.6);
  A.musicDuck(on && !A.scoreOn ? .35 : 1, on ? .4 : 2.5); if (moodOut) { moodOut.gain.cancelScheduledValues(t); moodOut.gain.setTargetAtTime(on ? .45 : 1, t, on ? .4 : 2.5); }
  if (on) { pulseT = t + .7; if (t - stingAt > 25) { stingAt = t; sting(); } }
}
function beat() {   // lub-dub, about 84 to the minute, under a held minor second
  const t = ctx.currentTime + .02; pulseT = t + 60 / 84;
  for (const [dt, f, v] of [[0, 58, .5], [.2, 50, .34]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f * 1.5, t + dt); o.frequency.exponentialRampToValueAtTime(f, t + dt + .09); g.gain.setValueAtTime(v, t + dt); g.gain.exponentialRampToValueAtTime(.0001, t + dt + .3); o.connect(g); g.connect(dangerOut); o.start(t + dt); o.stop(t + dt + .35); }
  if (!pulse) { const lp = filt('lowpass', 420, .8, gn(.05, dangerOut)); pulse = [osc('sawtooth', 98, lp), osc('sawtooth', 103.8, lp)]; }
}

A.moodActive = false;
/* test hook: every one-shot once, and each mood's step */
function force() { try { bird(.01); owl(.01); frog(.01); drip(.01); stoneEcho(.01); clang(.01, 0); clink(.01); sting(); beat(); for (const k in MOODS) { const m = Object.assign({ id: k }, MOODS[k].build({ dg: 'x' })); for (let i = 0; i < 8; i++) MOODS[k].step(m, ctx.currentTime + i * 5); for (const o of m.nodes) o.stop(); m.out.disconnect(); } return 'ok'; } catch (e) { return String(e); } }
A.ambient = { force, get beds() { return Object.keys(beds); }, get mood() { return moodWant; }, get danger() { return dangerOn; }, get state() { return lastSt; }, tick };
})();
</script>
