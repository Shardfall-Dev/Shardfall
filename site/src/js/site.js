// Progressive enhancement only: the site reads without this file.
(function () {
  var btn = document.querySelector('.contents-btn'), nav = document.getElementById('contents');
  if (btn && nav) {
    var set = function (open) { document.body.classList.toggle('nav-open', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) { var a = nav.querySelector('a'); a && a.focus(); } else btn.focus(); };
    btn.addEventListener('click', function (e) { e.preventDefault(); set(!document.body.classList.contains('nav-open')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) set(false); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) document.body.classList.remove('nav-open'); });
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
  // The trailer: a poster until clicked, never autoplay.
  document.querySelectorAll('.video').forEach(function (box) {
    var b = box.querySelector('.play-tr'); if (!b) return; b.hidden = false;
    b.addEventListener('click', function () {
      var v = document.createElement('video'); v.controls = true; v.autoplay = true; v.playsInline = true; v.src = box.dataset.src; v.poster = box.querySelector('img').src;
      v.setAttribute('aria-label', box.dataset.label || 'Trailer'); box.replaceChildren(v); v.focus();
    });
  });
})();
