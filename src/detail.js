/* ================= DETAIL: a slow phone draws less (docs/qa/PHONE_PERF_PASS.md) =================
   Options → Detail: Auto (default), Full (never lower anything) or Low (everything below at once). ?detail=auto|full|low forces it.
   The world itself is always drawn the same: the same ground in view, the same sprites, the same back buffer. What Auto sheds, one step
   at a time while frames stay under about 40 a second (DAYL.pace, src/daylight.js):
     1. the screen canvas goes from 3 to 2 pixels a point (names and bars a touch softer; less than half the pixels to fill);
     2. the morning mist; 3. the long shadows and the day's tint (both src/daylight.js);
     4. the screen canvas is as large as the back buffer, and the browser scales it up.
   A computer or a Steam Deck (one pixel a point) has no steps 1 and 4. Steps stay until the page is opened again or Detail is chosen
   anew. Automated browsers never step by themselves, so tests see one picture. */
const DETL = { lv: 0, k: 1, dirty: true, forced: null, at: 0 };
try { const q = new URLSearchParams(location.search).get('detail'); if (['auto', 'full', 'low'].includes(q)) DETL.forced = q; } catch (e) { }
const detlMode = () => DETL.forced || (SETTINGS.detail === 'full' || SETTINGS.detail === 'low' ? SETTINGS.detail : 'auto');
/* the screen canvas's share of the screen's own pixels: 1 is all of them */
function detlScale(dpr, dp) { const lv = detlMode() === 'low' ? 2 : detlMode() === 'full' ? 0 : DETL.lv; return lv === 2 ? Math.min(1, 1 / dp) : lv === 1 ? Math.min(1, Math.max(2 / dpr, 1 / dp)) : 1; }
/* one step down; false when there is none left on this screen (then the caller sheds something else) */
function detlStep(lv) { if (detlMode() !== 'auto' || DETL.lv >= lv) return false; const was = detlScale(DPR, DP); DETL.lv = lv; if (detlScale(DPR, DP) >= was - .02) return false; DETL.dirty = true; return true; }
function detlSet(v) { SETTINGS.detail = v; DETL.forced = null; DETL.lv = 0; DETL.dirty = true; DAYL.force(null); }
/* before a frame is drawn: a change of detail takes hold */
function detlApply() { DETL.dirty = false; if (detlMode() === 'low') DAYL.G.off = 2; resize(); }
function detlOptionRow(row, seg) { return row('Detail', seg('optdetail', detlMode(), [['auto', 'Auto'], ['full', 'Full'], ['low', 'Low']]), 'Auto: a slow phone draws names a little softer, then drops mist and long shadows, to keep the game smooth. Full: never. Low: from the start, and it saves battery. You see just as much of the world.'); }
window.__DETL = { DETL, mode: detlMode, scale: detlScale, step: detlStep, set: detlSet };
