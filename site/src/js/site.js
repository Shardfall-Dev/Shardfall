// Progressive enhancement only: the site reads without this file.
(function () {
  // Which site led here (owner, 2026-12-26; docs/server/NEWCOMER_STEPS.md): its name goes along to the game when Play is pressed, so that a
  // visitor from YouTube who reads a page first still counts as from YouTube. Nothing is stored in the browser: the name stands in the
  // address for the moment of a press, is taken off again at once, and is kept in this page's own history entry (a reload keeps it).
  (function () {
    var GAME = 'https://test.anniabreen.com', was = null, q, by, kept = history.state && history.state.from;
    try {
      q = new URLSearchParams(location.search); by = q.get('from') || q.get('utm_source') || kept;
      if (!by) { var h = (/^[a-z-]+:\/\/([^\/:?#]+)/.exec(document.referrer) || [])[1]; by = h && h !== location.hostname ? h : ''; }
      by = String(by || '').slice(0, 80);
      if (q.has('from')) { q.delete('from'); var rest = q.toString(); history.replaceState({ from: by }, '', location.pathname + (rest ? '?' + rest : '') + location.hash); }
    } catch (e) { return; }
    if (!by) return;
    var tag = function (e) {
      if (e.defaultPrevented) return;
      var a = e.target.closest && e.target.closest('a[href]'); if (!a || a === was) return;
      var u; try { u = new URL(a.href); } catch (x) { return; }
      if (u.origin !== GAME && (u.origin !== location.origin || !/(\/|\.html)$/.test(u.pathname) || u.pathname === location.pathname)) return;
      var plain = a.getAttribute('href'); u.searchParams.set('from', by); a.href = u.href; was = a;
      setTimeout(function () { a.setAttribute('href', plain); was = null; }, 0);   // copying the link gives the plain one
    };
    window.addEventListener('click', tag); window.addEventListener('auxclick', tag);
  })();
  // The contents drawer on narrow screens: a close button, Escape, a tap outside, focus kept inside while open, focus back after.
  var btn = document.querySelector('.contents-btn'), nav = document.getElementById('contents');
  if (btn && nav) {
    var isOpen = function () { return document.body.classList.contains('nav-open'); };
    var set = function (open, keepFocus) {
      document.body.classList.toggle('nav-open', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { var a = nav.querySelector('.side-close') || nav.querySelector('a'); a && a.focus(); } else if (!keepFocus) btn.focus();
    };
    btn.addEventListener('click', function (e) { e.preventDefault(); set(!isOpen()); });
    document.addEventListener('keydown', function (e) {
      if (!isOpen()) return;
      if (e.key === 'Escape') { e.preventDefault(); set(false); return; }
      if (e.key === 'Tab') {   // keep focus in the open drawer
        var f = [].slice.call(nav.querySelectorAll('a[href]')).filter(function (x) { return x.offsetParent !== null; }); if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    document.addEventListener('click', function (e) { if (isOpen() && !nav.contains(e.target) && !btn.contains(e.target)) set(false); });
    nav.addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (!a) return;
      if (a.classList.contains('side-close')) { e.preventDefault(); set(false); return; }
      set(false, true);
    });
    if (location.hash === '#contents' && window.matchMedia('(max-width:1179px)').matches) set(true);
  }
  // Tables fit the page (2026-12-16): a table too wide for its column first tries a compact setting, then becomes one card per
  // row (each cell under its column's name), so nothing scrolls sideways and no squeezed column makes rows hundreds of pixels tall.
  // Without this file the tables keep their sideways scroll.
  var tables = [].slice.call(document.querySelectorAll('.tablewrap > table, .tw > table'));
  tables.forEach(function (t) {
    var heads = [].map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent.trim(); });
    [].forEach.call(t.querySelectorAll('tbody tr'), function (tr) { [].forEach.call(tr.cells, function (c, i) { if (heads[i] && !c.hasAttribute('data-label')) c.setAttribute('data-label', heads[i]); }); });
  });
  var squeezed = function (t) {
    if (t.scrollWidth > t.parentElement.clientWidth + 1) return true;
    var cs = getComputedStyle(t), em = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight) || em * 1.4;
    // a squeezed column: a cell more than six lines tall but narrower than nine letters' width
    return [].some.call(t.querySelectorAll('tbody td'), function (c) { var r = c.getBoundingClientRect(); return r.height > lh * 6.5 && r.width < em * 9; });
  };
  var fit = function () {
    tables.forEach(function (t) {
      t.classList.remove('t-compact', 't-stack'); if (!squeezed(t)) return;
      t.classList.add('t-compact'); if (!squeezed(t)) return;
      t.classList.remove('t-compact'); t.classList.add('t-stack');
    });
  };
  if (tables.length) { fit(); var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(fit, 150); }); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); }
  // The video: a poster until clicked, never autoplay. The box keeps its shape while the video loads; if it cannot play,
  // the poster comes back with a message and a direct link.
  document.querySelectorAll('.video').forEach(function (box) {
    var b = box.querySelector('.play-tr'); if (!b) return; b.hidden = false;
    var poster = box.innerHTML;
    var start = function () {
      if (box.dataset.youtube) {   // nothing is loaded from YouTube before this press
        var f = document.createElement('iframe'); f.src = 'https://www.youtube-nocookie.com/embed/' + box.dataset.youtube + '?autoplay=1&rel=0';
        f.title = box.dataset.label || 'Video'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
        f.referrerPolicy = 'strict-origin-when-cross-origin'; box.replaceChildren(f); f.focus(); return;
      }
      var v = document.createElement('video'); v.controls = true; v.playsInline = true; v.preload = 'auto'; v.src = box.dataset.src;
      var im = box.querySelector('img'); v.poster = im.src; v.width = im.getAttribute('width'); v.height = im.getAttribute('height');
      v.setAttribute('aria-label', box.dataset.label || 'Video');
      if (box.dataset.captions) { var t = document.createElement('track'); t.kind = 'captions'; t.srclang = 'en'; t.label = 'English'; t.src = box.dataset.captions; v.appendChild(t); }
      v.addEventListener('error', function () {
        box.innerHTML = poster;
        var m = document.createElement('p'); m.className = 'vid-msg'; m.setAttribute('role', 'status');
        m.innerHTML = 'The video could not be played here. <a href="' + box.dataset.src + '">Open the video file</a> or <button type="button" class="retry">try again</button>.';
        box.appendChild(m); var r = box.querySelector('.play-tr'); if (r) { r.hidden = false; r.addEventListener('click', start); }
        m.querySelector('.retry').addEventListener('click', start);
      });
      box.replaceChildren(v); v.focus();
      var p = v.play(); if (p && p.catch) p.catch(function () {});   // started by the visitor's own click
    };
    b.addEventListener('click', start);
  });
  // The screenshot gallery: filter by subject, open a picture large (Escape or Close returns to the thumbnail).
  var gf = document.querySelector('.gal-filter');
  if (gf) {
    gf.hidden = false;
    gf.addEventListener('click', function (e) {
      var b2 = e.target.closest('button'); if (!b2) return;
      [].forEach.call(gf.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', x === b2 ? 'true' : 'false'); });
      [].forEach.call(document.querySelectorAll('.gal-group'), function (g) { g.hidden = !!b2.dataset.f && g.dataset.g !== b2.dataset.f; });
    });
  }
  var links = document.querySelectorAll('.shot-link');
  if (links.length && window.HTMLDialogElement) {
    var dlg = document.createElement('dialog'); dlg.className = 'lightbox'; dlg.setAttribute('aria-label', 'Screenshot');
    dlg.innerHTML = '<button type="button">Close</button><img alt=""><p></p>'; document.body.appendChild(dlg);
    var from = null;
    dlg.querySelector('button').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { dlg.querySelector('img').removeAttribute('src'); if (from) from.focus(); });
    [].forEach.call(links, function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault(); from = a; var im = dlg.querySelector('img');
        im.src = a.href; im.alt = a.querySelector('img').alt; dlg.querySelector('p').textContent = a.dataset.caption || '';
        dlg.showModal(); dlg.querySelector('button').focus();
      });
    });
  }
})();
