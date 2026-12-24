<script>
/* ================= SOUND: Web Audio player for the Shardfall sound pack (src/audio.js) =================
   Generic engine only: it knows the manifest, takes, voices, buses, mute and the page lifecycle.
   What plays where is decided by the game (sound section of src/game.js) through window.SFXA.
   - Takes come from SFX_DATA (base64 WAV bytes embedded by tools/embed_audio.py, keyed by the exact
     manifest path) in the offline build. The web build has no SFX_DATA: it fetches the small AAC copy from
     SFX_WEB (assets/audio/web/<path>.m4a) the first time a take is needed, or the WAV master in
     assets/audio/<path> where the browser cannot decode AAC.
   - Music (MUSIC, the Saltmarsh soundtrack) is one looping track at a time on its own bus, chosen by the
     game per area through SFXA.music(id). A track is downloaded only when an area first asks for it, and
     only the playing track stays decoded (a decoded minute of stereo is about 20 MB of memory).
   - Each take is decoded once, lazily, and cached; every playback gets its own BufferSource and nodes.
   - Never blocks the game: a sound whose take decodes too late for its moment is dropped. */
(function () {
'use strict';
const MAN = typeof SFX_MANIFEST !== 'undefined' ? SFX_MANIFEST : { events: {}, peak: {}, dur: {} };
const DATA = typeof SFX_DATA !== 'undefined' ? SFX_DATA : {};
const BASE = 'assets/audio/';
const WEB = typeof SFX_WEB !== 'undefined' ? SFX_WEB : null;
const MUS = typeof MUSIC !== 'undefined' ? MUSIC : {};
const AAC = (() => { try { return !!document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"'); } catch (e) { return false; } })();
const MASTER = .70, MAX_VOICES = 14;
const VARY = /^(step|swing|hit|block|parry|gather|bow|crossbow|projectile|skin)\.|\.(alert|attack|death|call)$/;   // heard again and again: no two quite alike
const LARGE = { 'gather.treefall': 1, 'wolf.howl': 1, 'magic.quake': 1, 'combat.blast': 1, 'boss.bell': 1, 'magic.storm': 1, 'world.beacon': 1, 'world.bell': 1 };
/* priority: UI 5 · danger/strike/door 3 · actions 2 · footsteps 1 · ambience 0 (distance lowers it further) */
const prioOf = ev => /^(ui|quest|skill|player)\./.test(ev) ? 5 : /^(hit|block|parry|combat|door|chest|gate|boss)\.|\.(alert|attack|death)$/.test(ev) ? 3 : /^step\./.test(ev) ? 1 : /^world\./.test(ev) ? 0 : 2;

let ctx = null, master = null, sfxBus = null, ambBus = null, musicBus = null, mp3Bus = null, muted = false, warmed = false;
const VOL = { amb: 1, music: 1 };   // the Options sliders (0..1), kept in the settings by the game; they scale the ambience bus and the music bus
const bufs = new Map();          // path -> AudioBuffer once decoded, Promise while decoding
const voices = new Set();        // live voices: { src, prio, amb, end }
const pending = new Set();       // requests not yet audible: { valid, cancel }
const lastTake = new Map();      // emitter|event -> path of the previous take; least recently used entries beyond LAST_TAKE_MAX are dropped
const LAST_TAKE_MAX = 512;
const unlockFns = [];

/* audio-only randomness: never touches combat, loot or world RNG */
let seed = (Date.now() ^ Math.floor((typeof performance !== 'undefined' ? performance.now() : 0) * 1000)) >>> 0;
function rand() { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }

function create() {
  if (ctx) return ctx; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  try { ctx = new AC(); } catch (e) { return null; }
  master = ctx.createGain(); master.gain.value = muted ? 0 : MASTER; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master); ambBus = ctx.createGain(); ambBus.connect(master);
  musicBus = ctx.createGain(); musicBus.connect(master);   // the soundtrack and the generated moods (src/ambience.js) run here on their own
  mp3Bus = ctx.createGain(); mp3Bus.connect(musicBus);      // the recorded tracks, so danger can duck them without touching the moods
  ambBus.gain.value = VOL.amb; musicBus.gain.value = VOL.music;
  return ctx;
}
/* An iPhone that was locked, or took a call, can come back with a context that says 'running' while its clock stands still, and nothing
   sounds. Each tap looks at the clock; if it has not moved since a tap a second or more ago, the context is stopped and started again. */
let clk = null;
function unstick() {
  if (ctx.state !== 'running' || document.hidden) { clk = null; return; }
  const now = Date.now(), at = ctx.currentTime; if (!clk || at !== clk.at) { clk = { at, t: now }; return; }
  if (now - clk.t < 1000 || !ctx.suspend) return; clk = null; const c = ctx; c.suspend().then(() => c.resume()).catch(() => { });
}
/* unlock or resume from a trusted gesture anywhere on the page, including HUD taps and keys */
function ensure() {
  if (!create()) return;
  unstick();
  if (ctx.state !== 'running' && !document.hidden) { const p = ctx.resume && ctx.resume(); if (p && p.then) p.then(onRunning, () => { }); else onRunning(); }
  else onRunning();
}
function onRunning() {
  if (!ctx || ctx.state !== 'running') return;
  if (!warmed) { warmed = true; for (const f of unlockFns) { try { f(ctx); } catch (e) { console.error(e); } } }
  musicApply(); if (inWorld) prefetchTakes();
}
for (const t of ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click']) document.addEventListener(t, ensure, true);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cancelPending(); stopCat('amb'); if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend().catch(() => { }); }
  else { if (ctx && ctx.state !== 'running' && ctx.resume) ctx.resume().catch(() => { }); pfResume(); }   // iOS may refuse until the next gesture; ensure() retries then
});

function b64bytes(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
/* web build: after the first gesture, quietly download every small take (about 2 MB in all) a few at a time,
   so a sound heard for the first time is ready for its moment; decoding still waits until it is played.
   The queue waits while the page is hidden or the device offline (no phone data spent in the background, no load
   started into a dead network) and its fetches are aborted when the page is left: a fetch the browser cuts off by a
   navigation fails noisily (Safari/WebKit logs "… due to access control checks" for each), an aborted one quietly. */
/* no game sound downloads before a world runs (API.inWorld): the sign-in and creator screens need none, and the
   email-confirmation link navigates away from them; WebKit cancels a page's loads before its pagehide fires, so the
   abort below could not stop those fetches failing noisily ("… due to access control checks"). */
let inWorld = false; const warmWait = [];
const takeBytes = new Map();     // web path -> Promise of bytes
function webBytes(url, signal) { let p = takeBytes.get(url); if (!p) { p = fetchBytes(url, signal); takeBytes.set(url, p); p.catch(() => takeBytes.delete(url)); } return p; }
let prefetched = false, pfQueue = [], pfStop = null, pfIdle = 0;
const pfPaused = () => document.hidden || (typeof navigator !== 'undefined' && navigator.onLine === false);
function pfNext() {
  if (!pfStop || pfStop.signal.aborted) return;
  if (pfPaused()) { pfIdle++; return; }   // this chain rests until the page is back and online (pfResume)
  const u = pfQueue.shift(); if (u) webBytes(u, pfStop.signal).then(pfNext, pfNext);
}
function pfResume() { if (pfPaused()) return; const n = pfIdle; pfIdle = 0; for (let i = 0; i < n; i++) pfNext(); }
function prefetchTakes() {
  if (prefetched || !WEB || !AAC || !CAN_FETCH || typeof fetch === 'undefined' || typeof AbortController === 'undefined') return; prefetched = true;
  pfQueue = Object.keys(MAN.dur || {}).map(rel => WEB + rel.replace(/\.wav$/, '.m4a')).filter(u => !takeBytes.has(u));
  pfStop = new AbortController(); pfIdle = 0; const stop = pfStop;
  setTimeout(() => { if (stop === pfStop) for (let i = 0; i < 4; i++) pfNext(); }, 1500);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (pfStop) pfStop.abort(); pfStop = null; prefetched = false; pfQueue = []; pfIdle = 0; });   // left: abort quietly; a page restored from the back-forward cache starts again at its next gesture
  window.addEventListener('online', pfResume);
}
/* opened straight from disk (file://) the browser refuses every fetch and logs an error for each, so don't try */
const CAN_FETCH = typeof location === 'undefined' || location.protocol !== 'file:';
async function fetchBytes(url, signal) { if (!CAN_FETCH) throw new Error('no network from file://: ' + url); const r = await fetch(url, signal ? { signal } : undefined); if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); }
function decodeBytes(ab) { return new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); }); }
function load(rel) {
  const have = bufs.get(rel); if (have) return have;
  const p = (async () => {
    let b = null;
    if (DATA[rel]) b = await decodeBytes(b64bytes(DATA[rel]));
    else {
      if (WEB && AAC) try { b = await decodeBytes((await webBytes(WEB + rel.replace(/\.wav$/, '.m4a'))).slice(0)); } catch (e) { b = null; }
      if (!b) b = await decodeBytes(await fetchBytes(BASE + rel));
    }
    bufs.set(rel, b); return b;
  })();
  bufs.set(rel, p); p.catch(e => { bufs.delete(rel); console.warn('sound', rel, e); });
  return p;
}
function takeFor(ev, key) {
  const files = MAN.events[ev].files, k = (key || '') + '|' + ev, prev = lastTake.get(k);
  let f = files[Math.floor(rand() * files.length)];
  if (files.length > 1 && f === prev) f = files[(files.indexOf(f) + 1 + Math.floor(rand() * (files.length - 1))) % files.length];
  lastTake.delete(k); lastTake.set(k, f); if (lastTake.size > LAST_TAKE_MAX) lastTake.delete(lastTake.keys().next().value); return f;
}
function voiceCount() { const now = ctx.currentTime; for (const v of voices) if (v.end < now) voices.delete(v); let n = voices.size; for (const r of pending) if (!r.src) n++; return n; }
function makeRoom(prio) {
  if (voiceCount() < MAX_VOICES) return true;
  let low = null; for (const v of voices) if (!low || v.prio < low.prio) low = v;
  if (!low || low.prio >= prio) return false;
  try { low.src.stop(); } catch (e) { } voices.delete(low); return true;
}

/* ---- music: one looping track, crossfaded; only the current one decoded ---- */
const MUSIC_VOL = .38, FADE = 2.2;
let musicOn = true, musicWant = null, musicCur = null, musicLoading = null, musicTok = 0;
const musicBytes = new Map();    // id -> Promise of the compressed bytes (small; kept so a return visit needs no download)
function musicFetch(id) {
  let p = musicBytes.get(id); if (p) return p;
  const t = MUS[id];
  p = (async () => { if (AAC) try { return { ab: await fetchBytes(t.web), web: true }; } catch (e) { } return { ab: await fetchBytes(t.mp3), web: false }; })();
  musicBytes.set(id, p); p.catch(e => { musicBytes.delete(id); console.warn('music', id, e); });
  return p;
}
async function musicDecode(id) {
  const got = await musicFetch(id);
  try { return await decodeBytes(got.ab.slice(0)); }                       // slice: decoding detaches the bytes
  catch (e) { if (!got.web) throw e; musicBytes.set(id, Promise.resolve({ ab: await fetchBytes(MUS[id].mp3), web: false })); return decodeBytes((await musicBytes.get(id)).ab.slice(0)); }
}
function musicFadeOut(cur) {
  if (!cur) return; const t = ctx.currentTime;
  cur.g.gain.cancelScheduledValues(t); cur.g.gain.setValueAtTime(cur.g.gain.value, t); cur.g.gain.linearRampToValueAtTime(0, t + FADE);
  try { cur.src.stop(t + FADE + .05); } catch (e) { }
}
function musicApply() {
  if (!ctx || ctx.state !== 'running') return;
  const id = musicOn && MUS[musicWant] ? musicWant : null;
  if ((musicCur ? musicCur.id : musicLoading) === id) return;
  const tok = ++musicTok; musicFadeOut(musicCur); musicCur = null; musicLoading = id;
  if (!id) return;
  musicDecode(id).then(buf => {
    if (tok !== musicTok || !ctx) return;
    musicLoading = null;
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    src.buffer = buf; src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(MUS[id].loopEnd || buf.duration, buf.duration);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(MUSIC_VOL, t + FADE); src.connect(g); g.connect(mp3Bus); src.start(t);
    musicCur = { id, src, g };
  }, e => { if (tok === musicTok) musicLoading = null; console.warn('music', id, e); });
}

/* where(): set by the game. Given a world point (and its emitter, if any) it returns null when the sound must
   not be heard (out of range, hidden, behind walls, another level) or { d: world distance, pan: -1..1 }. */
const API = {
  where: null,
  get ctx() { return ctx; }, get ambBus() { return ambBus; }, get mixMusic() { return musicBus; }, get muted() { return muted; },
  /* setVolume('amb' | 'music', 0..1): the Options sliders; safe before the context exists */
  setVolume(k, v) { v = Math.max(0, Math.min(1, +v || 0)); VOL[k] = v; if (!ctx) return; const b = k === 'amb' ? ambBus : musicBus; b.gain.cancelScheduledValues(ctx.currentTime); b.gain.setTargetAtTime(v, ctx.currentTime, .05); },
  volume(k) { return VOL[k]; },
  /* musicDuck(f, secs): the recorded track plays at f × its level (1 = normal); used while danger music plays */
  musicDuck(f, secs) { if (!ctx) return; mp3Bus.gain.cancelScheduledValues(ctx.currentTime); mp3Bus.gain.setTargetAtTime(f, ctx.currentTime, secs || .8); }, get musicBus() { return musicBus; }, rand, ensure,
  has: ev => !!MAN.events[ev], version: MAN.releaseVersion,
  onUnlock(f) { unlockFns.push(f); if (warmed) f(ctx); },
  warm(evs) { if (!ctx) return; if (!inWorld) { warmWait.push(evs); return; } for (const ev of evs) if (MAN.events[ev]) load(takeFor(ev, 'warm')); },
  /* the game calls this when a world (offline or online) starts: warming and the take prefetch may begin */
  inWorld() { if (inWorld) return; inWorld = true; for (const evs of warmWait.splice(0)) API.warm(evs); if (ctx && ctx.state === 'running') prefetchTakes(); },
  /* play(ev, o): o.pos {x,y} world point (omit for UI and the player's own centred sounds) · o.ent emitter
     o.range culling distance (default 18, large impacts 28) · o.gain extra gain · o.prio · o.key emitter key
     o.rate playback speed (pitch: a big troll slower than a small one); steps, blows, strokes and creatures also vary by a few per cent
     o.pan side (-1..1) for a sound with no place
     o.peakIn seconds until the take's loudest moment should land (swings) · o.delay seconds · o.valid() keeps a
     not-yet-audible sound alive · o.late seconds a late decode may slip (default .15) · o.amb ambience bus */
  play(ev, o) {
    o = o || {}; const E = MAN.events[ev];
    if (!E || muted || !ctx || ctx.state !== 'running' || document.hidden) return null;
    let gain = E.gain * (o.gain === undefined ? 1 : o.gain), pan = o.pan || 0, prio = o.prio === undefined ? prioOf(ev) : o.prio;
    if (o.pos) {
      const range = o.range || (LARGE[ev] ? 28 : 18), w = API.where && API.where(o.pos, o.ent);
      if (!w || w.d > range) return null;
      const near = 2.5; if (w.d > near) gain *= Math.pow(1 - (w.d - near) / (range - near), 1.6);
      pan = w.pan || 0; prio -= w.d / range;
    }
    if (gain < .004 || !makeRoom(prio)) return null;
    const rel = takeFor(ev, o.key), now = ctx.currentTime, rate = (o.rate || 1) * (VARY.test(ev) ? .96 + rand() * .08 : 1);
    let when = now + (o.delay || 0); if (o.peakIn !== undefined) when = Math.max(now, now + o.peakIn - (MAN.peak[rel] || 0) / rate);
    const late = o.late === undefined ? .15 : o.late;
    const req = { valid: o.valid, src: null, dead: false, cancel() { this.dead = true; pending.delete(this); if (this.src) try { this.src.stop(); } catch (e) { } } };
    pending.add(req);
    const start = buf => {
      if (req.dead || !ctx || muted) return pending.delete(req);
      const t = ctx.currentTime; if (t > when + late) return pending.delete(req);   // decoded after its moment: obsolete
      const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g);
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(o.amb ? ambBus : sfxBus); } else g.connect(o.amb ? ambBus : sfxBus);
      const at = Math.max(t, when), v = { src, prio, amb: !!o.amb, end: at + buf.duration / rate + .05 }; req.src = src; req.at = at;
      src.onended = () => { voices.delete(v); pending.delete(req); };
      voices.add(v); src.start(at); if (at <= t + .02) pending.delete(req); else req.voice = v;
    };
    const b = bufs.get(rel); if (b && !b.then) start(b); else load(rel).then(start, () => pending.delete(req));
    return req;
  },
  /* per frame: a scheduled sound whose action was cancelled before it became audible is dropped */
  tick() { if (!ctx) return; tickLoops(); const t = ctx.currentTime; for (const r of [...pending]) { if (r.at !== undefined && r.at <= t) { pending.delete(r); continue; } if (r.valid && !r.valid()) { r.cancel(); if (r.voice) voices.delete(r.voice); } } },
  cancelPending, stopCat, bed, loopInto,
  /* UOR-9a: the context and the ambience bus for sounds made in code (src/weather.js rain, wind, thunder); null until the first gesture */
  audioGraph() { return ctx ? { ctx, bus: ambBus } : null; },
  /* music(id): the track this area wants (a MUSIC id, or null for silence); safe to call every frame */
  music(id) { if (id === musicWant) return; musicWant = id; musicApply(); },
  get musicOn() { return musicOn; }, set musicOn(v) { musicOn = !!v; musicApply(); },
  get musicNow() { return musicCur ? musicCur.id : null; },
  setMuted(m) {
    muted = !!m; if (!ctx) return; const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t);
    if (muted) { master.gain.setTargetAtTime(0, t, .015); cancelPending(); setTimeout(() => { if (muted) stopCat('all'); }, 120); }
    else master.gain.setTargetAtTime(MASTER, t, .02);
  },
  get stats() { return { voices: voices.size, pending: pending.size, lastTake: lastTake.size, bufs: bufs.size, loops: loops.size, decoded: [...bufs.values()].filter(b => !b.then).length, state: ctx ? ctx.state : 'none' }; }
};
/* bed(id, ev, o): a recorded sound that keeps going (a campfire). Call it a few times a second with o.pos and o.range; it starts,
   follows your distance and side, and stops by itself about a second after the calls end or the place falls silent. The event's
   "loop" in the manifest is the length that repeats; the file holds a little more, so the seam survives a decoder's padding. */
const loops = new Map(), LOOP_IN = .1;
function bed(id, ev, o) {
  const E = MAN.events[ev]; if (!E || !E.loop || muted || !ctx || ctx.state !== 'running' || document.hidden) return;
  const w = API.where && API.where(o.pos, o.ent), near = 2, d = w ? w.d : Infinity;
  const g = d >= o.range ? 0 : E.gain * (o.gain === undefined ? 1 : o.gain) * (d > near ? Math.pow(1 - (d - near) / (o.range - near), 1.6) : 1);
  let L = loops.get(id);
  if (!L) {
    if (g < .004) return;
    L = { src: null, seen: 0 }; loops.set(id, L);
    Promise.resolve(load(E.files[0])).then(buf => {   // load() hands back the buffer itself once it is decoded
      if (loops.get(id) !== L) return;
      const src = ctx.createBufferSource(), v = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.buffer = buf; src.loop = true; src.loopStart = LOOP_IN; src.loopEnd = LOOP_IN + E.loop; v.gain.value = 0;
      src.connect(v); if (p) { v.connect(p); p.connect(ambBus); } else v.connect(ambBus);
      src.start(0, LOOP_IN + rand() * E.loop); Object.assign(L, { src, v, p });
    }, () => loops.delete(id));
  }
  L.seen = performance.now(); L.quiet = g < .004;
  if (L.src) { const t = ctx.currentTime; L.v.gain.setTargetAtTime(g, t, .25); if (L.p && w) L.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, w.pan || 0)), t, .25); }
}
/* loopInto(ev, out): a recorded loop played into a node of yours (the weather and the place's own hum set the level). Returns { stop } */
function loopInto(ev, out) {
  const E = MAN.events[ev]; let src = null, off = false; if (!E || !E.loop || !ctx) return null;
  Promise.resolve(load(E.files[0])).then(buf => {
    if (off) return; src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = LOOP_IN; src.loopEnd = LOOP_IN + E.loop;
    const g = ctx.createGain(); g.gain.value = E.gain; src.connect(g); g.connect(out); src.start(0, LOOP_IN + rand() * E.loop);
  }, () => { });
  return { stop() { off = true; if (src) try { src.stop(); } catch (e) { } } };
}
function endLoop(id, L) { loops.delete(id); if (!L.src) return; const t = ctx.currentTime; L.v.gain.setTargetAtTime(0, t, .2); try { L.src.stop(t + 1.2); } catch (e) { } }
function tickLoops() { const now = performance.now(); for (const [id, L] of loops) if (L.quiet || now - L.seen > 900) endLoop(id, L); }
function cancelPending() { for (const r of [...pending]) { r.cancel(); if (r.voice) voices.delete(r.voice); } pending.clear(); }
function stopCat(cat) { for (const v of [...voices]) if (cat === 'all' || (cat === 'amb') === v.amb) { try { v.src.stop(); } catch (e) { } voices.delete(v); } for (const [id, L] of loops) endLoop(id, L); }
window.SFXA = API;
})();
</script>
