<script>
/* ================= ART LOADING (src/artload.js) =================
   One place that knows where a picture comes from. The committed build carries every picture inside the page as a data: URL, and there this
   file changes nothing. The realm server serves the same build packed (tools/web/pack.js): the pictures are files of their own, named by their
   content, kept by the browser between visits and versions, and the page says so in window.SF_PACK. Then (SF_ART.remote):
     - a picture that fails to arrive is asked for again a few times before anyone hears of it (a phone's line drops);
     - what the first screen needs is counted, so a loading bar can show it;
     - what can wait (SF_ART.later) starts once the world stands and its pictures are in, one after the other, at low priority.
   Nothing here decides what a picture looks like: the packed files are lossless and compared pixel by pixel when they are made. */
const SF_ART = (() => {
  'use strict';
  const PACK = typeof window !== 'undefined' && window.SF_PACK || null, remote = !!PACK, TRIES = [700, 2000, 5000, 10000, 20000];
  const st = { want: 0, got: 0, lost: 0, quiet: !remote, world: false };
  const later = [], saver = () => { try { return !!navigator.connection.saveData; } catch (e) { return false; } };
  /* a picture: o.count = the screen waits for it (the loading bar), o.low = it can wait for everything else */
  function img(src, o) {
    const im = new Image(); if (!remote || /^data:/.test(src)) { im.src = src; return im; }
    let n = 0; o = o || {}; if (o.low) im.fetchPriority = 'low'; if (o.count) st.want++;
    const over = ok => { if (o.count) { st.got++; o.count = false; } if (!ok) st.lost++; };
    im.addEventListener('load', () => over(true), { once: true });
    im.addEventListener('error', ev => { if (n >= TRIES.length) return over(false); ev.stopImmediatePropagation(); setTimeout(() => { im.src = src; }, TRIES[n++]); });   // registered first, so an onerror set later hears only the last failure
    im.src = src; return im;
  }
  /* loaded and decoded, or null when it is lost for good */
  const ready = im => new Promise(res => {
    const ok = () => { if (im.decode) im.decode().then(() => res(im), () => res(null)); else res(im); };
    if (im.complete && im.naturalWidth) ok(); else { im.addEventListener('load', ok, { once: true }); im.onerror = () => res(null); } });
  /* the art modules that hold bare base64 (the paper dolls, the creator): in the packed page the same field holds '@' and a file's address */
  const b64 = (s, mime) => s[0] === '@' ? s.slice(1) : 'data:' + mime + ';base64,' + s;
  /* a 3D figure sheet: beside the build as PNG; packed as WebP, with its folder's version so the browser may keep it for good */
  const sheet = (base, k) => { const v = PACK && PACK.h3 && PACK.h3.v[k.slice(0, k.lastIndexOf('/'))]; return base + k + (v ? '.webp?v=' + v : '.png'); };
  /* work that is not needed for the first screen. In the single file it runs at once, as it always did */
  let running = false;
  async function drain() { if (running) return; running = true; while (later.length) { try { await later.shift()(); } catch (e) { console.warn('art', e); } await new Promise(r => setTimeout(r, 30)); } running = false; }
  function whenQuiet(f) { if (!remote) { f(); return; } later.push(f); if (st.quiet) drain(); }
  function quiet() { if (st.quiet) return; st.quiet = true; drain(); }
  /* fetch into the browser's cache without decoding: a creature that came into range but is not on the screen yet */
  const warmed = new Set(); function warm(src) { if (!remote || !src || /^data:/.test(src) || warmed.has(src) || saver()) return; warmed.add(src); fetch(src, { priority: 'low' }).then(r => r.blob()).catch(() => warmed.delete(src)); }
  /* the first look at the world: a cover with a bar until what stands around you is in (mine(): is your own figure drawn yet), never longer
     than MAX, and gone at once on a key or a tap: the game already runs beneath it */
  const MAX = 8000;
  const covered = () => { const el = st.world && document.getElementById('artcover'); return !!el && !el.dataset.off; };   // the world is drawn, but nobody sees it yet
  function cover(mine) {
    if (!remote || st.world) return; st.world = true; const t0 = performance.now(), el = document.createElement('div'); let calm = 0, w0 = st.want, g0 = st.got;
    el.id = 'artcover'; el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;inset:0;z-index:19;background:#0a0f16;color:#eadcbc;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:600 18px Cinzel,Georgia,serif;transition:opacity .25s';
    el.innerHTML = '<span>Entering Anniabreen…</span><div style="width:min(280px,60vw);height:8px;border:1px solid #b08d4a;border-radius:5px;overflow:hidden"><i style="display:block;height:100%;width:0;background:#e0c27a;transition:width .2s"></i></div>';
    const bar = el.querySelector('i'), end = () => { if (!el.parentNode || el.dataset.off) return; el.dataset.off = 1; clearInterval(iv); el.style.opacity = 0; el.style.pointerEvents = 'none'; setTimeout(() => el.remove(), 260); for (const t of ['keydown', 'pointerdown']) removeEventListener(t, end, true); };
    const iv = setInterval(() => {
      let own = true; try { own = !mine || !!mine(); } catch (e) { }
      const n = st.want - w0, k = st.got - g0; bar.style.width = Math.round(100 * (n ? (k + (own ? 1 : 0)) / (n + 1) : own ? 1 : .5)) + '%';
      calm = own && st.got >= st.want ? calm + 1 : 0; if (calm >= 3 || performance.now() - t0 > MAX) end();
    }, 60);
    for (const t of ['keydown', 'pointerdown']) addEventListener(t, end, true); document.body.appendChild(el);
    const q = setInterval(() => { if (st.got >= st.want || performance.now() - t0 > 30000) { clearInterval(q); setTimeout(quiet, 1500); } }, 500);
  }
  return { remote, st, img, ready, b64, sheet, whenQuiet, warm, cover, covered, saver };
})();
</script>
