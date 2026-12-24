/* ================= DETAIL: a slow phone draws less (docs/qa/PHONE_PERF_PASS.md) =================
   Options → Detail: Auto (default), Full (never lower anything) or Low (everything below at once). ?detail=auto|full|low forces it.
   The world itself is always drawn the same: the same ground in view, the same sprites, the same back buffer. What Auto sheds, one step
   at a time while frames stay under about 40 a second (DAYL.pace, src/daylight.js):
     1. the screen canvas goes from 3 to 2 pixels a point (names and bars a touch softer; less than half the pixels to fill);
     2. the morning mist; 3. the long shadows and the day's tint (both src/daylight.js);
     4. the screen canvas is as large as the back buffer, and the browser scales it up.
   A computer has steps of its own (docs/qa/PC_GRAPHICS_PASS.md): on Windows a page cannot choose the graphics card, so a laptop with a fast
   one still draws the game on its built-in chip, often on a very sharp screen. For every two seconds the frames actually drawn are judged:
     a. on a screen faster than 60 a second, frames that come unevenly: draw every second (third, fourth) refresh, never under about 60;
     b. frames that come late: calmer water, then no mist, then no long shadows and tint;
     c. still slow, and the picture is larger than PC_BUDGET: draw it a little closer, as phones do, so there is less to fill.
   Steps stay until the page is opened again or Detail is chosen anew. Automated browsers never step by themselves, so tests see one picture. */
const DETL = { lv: 0, pc: 0, k: 1, dirty: true, forced: null, at: 0 };
try { const q = new URLSearchParams(location.search).get('detail'); if (['auto', 'full', 'low'].includes(q)) DETL.forced = q; } catch (e) { }
const detlMode = () => DETL.forced || (SETTINGS.detail === 'full' || SETTINGS.detail === 'low' ? SETTINGS.detail : 'auto');
/* the screen canvas's share of the screen's own pixels: 1 is all of them */
function detlScale(dpr, dp) { const lv = detlMode() === 'low' ? 2 : detlMode() === 'full' ? 0 : DETL.lv; return lv === 2 ? Math.min(1, 1 / dp) : lv === 1 ? Math.min(1, Math.max(2 / dpr, 1 / dp)) : 1; }
/* one step down; false when there is none left on this screen (then the caller sheds something else) */
function detlStep(lv) { if (detlMode() !== 'auto' || DETL.lv >= lv) return false; const was = detlScale(DPR, DP); DETL.lv = lv; if (detlScale(DPR, DP) >= was - .02) return false; DETL.dirty = true; return true; }
function detlSet(v) { SETTINGS.detail = v; DETL.forced = null; DETL.lv = 0; DETL.pc = 0; PACE.n = 1; PACE.gaps.length = PACE.raw.length = 0; DETL.dirty = true; DAYL.force(null); }
/* ---- computers ---- */
const PC_BUDGET = 2300000;   // back-buffer pixels: about a full-HD screen's
const PACE = { n: 1, i: 0, t: 0, drawn: 0, raw: [], gaps: [], bad: 0 };   // n: every nth refresh is drawn
const detlPhone = () => Math.min(VW, VH) < 600 || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
const detlPc = () => { const m = detlMode(); return m === 'full' ? 0 : m === 'low' ? 4 : DETL.pc; };   // 1 calmer water, 2 no mist, 3 no long shadows, 4 a closer picture
const detlCalm = () => detlPc() >= 1 && !detlPhone();   // src/water.js: the moving water at half size
/* what a window of frames asks for. raw: ms between screen refreshes; gaps: ms between drawn frames; n: every nth refresh is drawn now.
   → { n, late }: the new n, and whether so many frames came late that something must go. Pure (tests/perf/pc-pace.test.js) */
function detlJudge(raw, gaps, n) {
  const at = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)], T = Math.max(2, at(raw, .1)), max = Math.max(1, Math.floor(17.2 / T)); n = Math.min(n, max);   // the window may have moved to a slower screen
  const want = n * T, off = gaps.filter(g => g > want * 1.5).length / gaps.length, late = gaps.filter(g => g > 25).length / gaps.length;
  if (off > .1 && n < max) return { n: n + 1, late: false };
  return { n, late: late > .1, slow: late > .35 };
}
/* once per screen refresh, before anything else (src/game.js loop): true when this refresh is left out */
function detlSkip(t) {
  const d = t - PACE.t; PACE.t = t; if (!P || detlMode() === 'full' || navigator.webdriver && !DETL.test || detlPhone()) return false;
  if (d > 250 || SF_ART.covered()) { PACE.raw.length = PACE.gaps.length = PACE.bad = 0; PACE.drawn = t; return false; }   // hidden, or still behind the loading cover: says nothing
  PACE.raw.push(d); if (++PACE.i % PACE.n) return true;
  PACE.gaps.push(t - PACE.drawn); PACE.drawn = t; if (PACE.gaps.length < 30 || PACE.raw.reduce((a, b) => a + b, 0) < 2000) return false;
  const j = detlJudge(PACE.raw, PACE.gaps, PACE.n); PACE.raw.length = PACE.gaps.length = 0; PACE.n = j.n;
  PACE.bad = j.late ? PACE.bad + 1 : 0; if (PACE.bad < 2 || detlMode() !== 'auto') return false; PACE.bad = 0;   // two windows running: one hiccup (art arriving, a new district) is not a slow computer
  if (DETL.pc < 3 || DETL.pc < 4 && j.slow && LB.width * LB.height > PC_BUDGET) { DETL.pc++; DETL.dirty = true; gpuHint(); } else detlStep(2);
  return false;
}
/* the back buffer's divisor on a computer: larger once step c is reached */
function detlDivisor(dp, pw, ph) { return detlPc() >= 4 && !detlPhone() && pw * ph / (dp * dp) > PC_BUDGET ? Math.sqrt(pw * ph / PC_BUDGET) : dp; }

/* ---- which graphics chip draws this page: only the player can change that, in Windows' own settings ---- */
let GPU_NAME = null;
function gpuName() {
  if (GPU_NAME !== null) return GPU_NAME; GPU_NAME = '';
  try { const g = WTR.g || document.createElement('canvas').getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info'); GPU_NAME = String(g ? g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) : ''); } catch (e) { }
  return GPU_NAME;
}
/* → 'none' (the browser draws without a graphics card), 'builtin' or '' (a card of its own, or the browser does not say) */
function gpuKind(name) { return /SwiftShader|Basic Render|llvmpipe|Software/i.test(name) ? 'none' : /Intel(?!.*\bArc\b.*\b[AB]\d{3})|Radeon(\(TM\)|™)?( RX)?( Vega)?( \d+M?)? Graphics/i.test(name) ? 'builtin' : ''; }
const GPU_TIPS = { none: 'Your browser draws the game without your graphics card, which is slow. Turn on "hardware acceleration" (or "graphics acceleration") in the browser\'s settings, then restart the browser.',
  builtin: 'Your browser draws the game on the graphics chip built into the processor. If this PC also has a faster card (NVIDIA or AMD), open Windows Settings, System, Display, Graphics, choose your browser, set it to High performance, then close the browser and open it again.' };
function gpuTip() { const k = gpuKind(gpuName()); return k === 'builtin' && !/Windows/.test(navigator.userAgent) ? '' : GPU_TIPS[k] || ''; }
/* once per browser, and only when the game has had to draw less */
function gpuHint() { const t = !SETTINGS.gpuHint && gpuTip(); if (!t) return; SETTINGS.gpuHint = 1; saveSettings(); log(t + ' You can read this again under Options, Detail.', '#ffd678'); }

/* before a frame is drawn: a change of detail takes hold */
function detlApply() { DETL.dirty = false; if (detlMode() === 'low') DAYL.G.off = 2; else if (!detlPhone()) DAYL.G.off = Math.max(DAYL.G.off, Math.min(2, detlPc() - 1)); resize(); }
function detlOptionRow(row, seg) { return row('Detail', seg('optdetail', detlMode(), [['auto', 'Auto'], ['full', 'Full'], ['low', 'Low']]), 'Auto: a slow phone or computer drops mist, long shadows and fine detail, to keep the game smooth; on a very large screen the view may also come a little closer. Full: never. Low: from the start, and it saves battery.' + (gpuTip() && !detlPhone() ? '<br>' + gpuTip() : '')); }
window.__DETL = { DETL, mode: detlMode, scale: detlScale, step: detlStep, set: detlSet, judge: detlJudge, skip: detlSkip, PACE, pc: detlPc, gpuKind, gpuTip, gpuHint };
