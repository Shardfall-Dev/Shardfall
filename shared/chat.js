/* Shardfall overhead chat rules (SF_CHAT) — v0.59. Classic Ultima Online speech: no chat window; a line you say appears
   over your head for a few seconds and only people near you see it. One pure file (no DOM, no network, no clock of its
   own) shared by the game (build.sh puts it into the page) and the server (server/src/realtime/gateway.ts):
     clean(text)          the one sanitiser: control and bidi characters out, one line, trimmed, at most MAX_LEN characters
     seconds(text)        how long a line stays over the head (longer lines stay longer, capped)
     wrap(text, measure, maxW)   greedy word wrap into lines for drawing; measure(str) → pixel width
     inRange(a, b, range) true when both positions are known and within range tiles (straight-line)
     limiter(opts)        per-speaker rate limit: burst + refill + repeat guard; take(now, text) → { ok, reason }
   Range and limits are decided by the server; the client uses the same numbers only to cut off what it would not draw. */
(function (root, factory) {
  const C = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.SF_CHAT = C;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const C = { VERSION: '1.0.0' };
  C.MAX_LEN = 100;          // characters per line (UO allowed about this much)
  C.RANGE = 18;             // tiles: who hears a line (UO: about one screen)
  C.BURST = 3;              // lines allowed at once
  C.REFILL_S = 2;           // one more line every 2 seconds
  C.REPEAT_S = 5;           // the same line again within 5 seconds is dropped
  C.SHOW_MIN = 3; C.SHOW_MAX = 8;

  // eslint-disable-next-line no-control-regex
  const BAD = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿\ud800-\udfff]/gu;
  C.clean = (s, max) => {
    max = max || C.MAX_LEN; if (typeof s !== 'string') return '';
    const t = s.replace(BAD, ' ').replace(/\s+/g, ' ').trim(); const cps = Array.from(t);
    return cps.length > max ? cps.slice(0, max).join('').trimEnd() : t;
  };
  C.seconds = t => Math.min(C.SHOW_MAX, C.SHOW_MIN + Array.from(String(t || '')).length * 0.045);

  /* a word as the characters a reader sees: an emoji with its skin tone or joined family, or a letter with its accents, is one */
  const SEG = typeof Intl === 'object' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const glyphs = w => /^[\x20-\x7e]*$/.test(w) ? w.split('') : SEG ? Array.from(SEG.segment(w), s => s.segment) : Array.from(w);
  C.wrap = (text, measure, maxW) => {
    const words = String(text).split(' '), lines = []; let cur = '';
    for (let w of words) {
      for (let cs = glyphs(w); measure(w) > maxW && cs.length > 1;) {   // a word longer than a line is cut, between whole characters (SF-QA-006)
        let k = cs.length; while (k > 1 && measure(cs.slice(0, k).join('')) > maxW) k--;
        if (cur) { lines.push(cur); cur = ''; } lines.push(cs.slice(0, k).join('')); cs = cs.slice(k); w = cs.join('');
      }
      const next = cur ? cur + ' ' + w : w;
      if (cur && measure(next) > maxW) { lines.push(cur); cur = w; } else cur = next;
    }
    if (cur) lines.push(cur); return lines;
  };

  C.inRange = (a, b, range) => {
    if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return false;
    return Math.hypot(a.x - b.x, a.y - b.y) <= (range == null ? C.RANGE : range);
  };

  /* take(nowMs, cleanedText, again?) → { ok: true } or { ok: false, reason: 'rate' | 'repeat' | 'empty' }; again: the line may repeat
     (an order to a ship's tillerman, "Forward one" said twice), the rate limit still holds */
  C.limiter = opt => {
    const o = Object.assign({ burst: C.BURST, refill: C.REFILL_S, repeat: C.REPEAT_S }, opt);
    let tokens = o.burst, last = null, lastText = '', lastAt = -Infinity;
    return { take(now, text, again) {
      if (!text) return { ok: false, reason: 'empty' };
      if (last !== null) tokens = Math.min(o.burst, tokens + (now - last) / 1000 / o.refill); last = now;
      if (!again && text.toLowerCase() === lastText && now - lastAt < o.repeat * 1000) return { ok: false, reason: 'repeat' };
      if (tokens < 1) return { ok: false, reason: 'rate' };
      tokens -= 1; lastText = text.toLowerCase(); lastAt = now; return { ok: true };
    } };
  };
  return C;
});
