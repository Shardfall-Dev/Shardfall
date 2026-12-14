// Progressive enhancement only: the site reads without this file.
(function () {
  var btn = document.querySelector('.contents-btn'), nav = document.getElementById('contents');
  if (btn && nav) {
    var set = function (open) { document.body.classList.toggle('nav-open', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) { var a = nav.querySelector('a'); a && a.focus(); } else btn.focus(); };
    btn.addEventListener('click', function (e) { e.preventDefault(); set(!document.body.classList.contains('nav-open')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) set(false); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) document.body.classList.remove('nav-open'); });
  }
  // The trailer: a poster until clicked, never autoplay.
  document.querySelectorAll('.video').forEach(function (box) {
    var b = box.querySelector('.play-tr'); if (!b) return; b.hidden = false;
    b.addEventListener('click', function () {
      var v = document.createElement('video'); v.controls = true; v.autoplay = true; v.playsInline = true; v.src = box.dataset.src; v.poster = box.querySelector('img').src;
      v.setAttribute('aria-label', box.dataset.label || 'Trailer'); box.replaceChildren(v); v.focus();
    });
  });
})();
