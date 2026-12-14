/* Trailer capture, init script (Playwright addInitScript). Dev-only: nothing here ships to players.
   1. A virtual clock. requestAnimationFrame, performance.now, Date.now, setTimeout and setInterval all follow window.__TR.vt (ms), which
      moves only when the harness calls __TR.tick(dtMs). The game's loop, its fixed simulation step (STEPPER, 0.05 s), animations and UI
      timers therefore replay identically on every run, at any speed, with any frame rate of the machine.
   2. An audio log. Every AudioBufferSourceNode that starts is recorded with its virtual time, the sound file it was decoded from, its
      gain, pan and loop flag, so the edit can re-render the game's own audio offline (tools/trailer/audio_render.py) in step with the frames.
      Nothing is mixed in from outside the game. */
(() => {
  const TR = window.__TR = { vt: 0, base: Date.UTC(2026, 11, 14, 12, 0, 0), raf: [], timers: [], tid: 1, audio: [], on: true, frames: 0 };
  const realRaf = window.requestAnimationFrame.bind(window), realNow = performance.now.bind(performance);
  performance.now = () => TR.vt; Date.now = () => TR.base + TR.vt;
  window.requestAnimationFrame = cb => { TR.raf.push(cb); return TR.raf.length; };
  window.cancelAnimationFrame = id => { if (TR.raf[id - 1]) TR.raf[id - 1] = null; };
  const addTimer = (fn, ms, every, args) => { const id = TR.tid++; TR.timers.push({ id, at: TR.vt + Math.max(0, +ms || 0), every: every ? Math.max(1, +ms || 0) : 0, fn, args }); return id; };
  window.setTimeout = (fn, ms, ...a) => addTimer(typeof fn === 'function' ? fn : () => (0, eval)(fn), ms, false, a);
  window.setInterval = (fn, ms, ...a) => addTimer(typeof fn === 'function' ? fn : () => (0, eval)(fn), ms, true, a);
  window.clearTimeout = window.clearInterval = id => { TR.timers = TR.timers.filter(t => t.id !== id); };
  /* one video frame: advance virtual time by dtMs, fire due timers in order, then run the animation callbacks once */
  TR.tick = dtMs => {
    const end = TR.vt + dtMs;
    for (let guard = 0; guard < 5000; guard++) {
      let n = null; for (const t of TR.timers) if (t.at <= end && (!n || t.at < n.at)) n = t;
      if (!n) break; TR.vt = Math.max(TR.vt, n.at);
      if (n.every) n.at += n.every; else TR.timers = TR.timers.filter(t => t !== n);
      try { n.fn(...(n.args || [])); } catch (e) { console.error('timer', e); }
    }
    TR.vt = end; const q = TR.raf; TR.raf = [];
    for (const cb of q) if (cb) try { cb(TR.vt); } catch (e) { console.error('raf', e); }
    TR.frames++;
  };
  /* Math.random follows a fixed seed too, so anything the game draws by chance outside its own seeded streams (idle phases, ambience) repeats */
  { let a = 0x51ED270B; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  /* ---- audio log ---- */
  const F = window.fetch.bind(window); window.fetch = function (u, o) { return F(u, o).then(r => { const url = String(r.url || u); if (/\.(mp3|ogg|wav|m4a|webm)(\?|$)/i.test(url)) { const ab = r.arrayBuffer.bind(r); r.arrayBuffer = () => ab().then(b => { b.__rel = url.replace(/^.*\/assets\//, 'assets/'); return b; }); } return r; }); };
  const sl = ArrayBuffer.prototype.slice; ArrayBuffer.prototype.slice = function (...a) { const r = sl.apply(this, a); if (this.__rel) r.__rel = this.__rel; return r; };   // the engine decodes a copy (.slice(0)): keep the file name on it
  const wrapCtx = AC => { if (!AC) return AC; const P = AC.prototype, dec = P.decodeAudioData;
    P.decodeAudioData = function (ab, ok, bad) { const rel = ab && ab.__rel; const p = dec.call(this, ab).then(buf => { if (rel) buf.__rel = rel; return buf; }); if (ok) p.then(ok, bad); return p; };
    const cbs = P.createBufferSource; P.createBufferSource = function () { const s = cbs.call(this), st = s.start.bind(s), cn = s.connect.bind(s);
      s.connect = function (d, ...r) { if (d && d.gain !== undefined && !s.__g) s.__g = d; return cn(d, ...r); };
      s.start = function (when, ...r) { try { const g = s.__g, p = g && g.__p; const bus = p ? p.__bus : g && g.__bus;
        TR.audio.push({ vt: Math.round(TR.vt), rel: s.buffer && s.buffer.__rel || null, dur: s.buffer ? +s.buffer.duration.toFixed(3) : 0, loop: !!s.loop, gain: g ? +g.gain.value.toFixed(4) : 1, pan: p ? +p.pan.value.toFixed(3) : 0, in: when === undefined ? 0 : Math.round((when - this.context.currentTime) * 1000) }); } catch (e) {}
        return st(when, ...r); }; return s; };
    const cg = P.createGain; P.createGain = function () { const g = cg.call(this), c = g.connect.bind(g); g.connect = function (d, ...r) { if (d && d.pan !== undefined) g.__p = d; return c(d, ...r); }; return g; };
    return AC; };
  wrapCtx(window.AudioContext); wrapCtx(window.webkitAudioContext);
  void realRaf; void realNow;
})();
