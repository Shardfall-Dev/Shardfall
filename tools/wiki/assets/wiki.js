// Table filter: <input class="filter" data-for="id"> hides rows of the tables inside #id that do not contain the text.
document.querySelectorAll('.filter').forEach(function (inp) {
  inp.addEventListener('input', function () {
    var q = inp.value.trim().toLowerCase(), box = document.getElementById(inp.dataset.for); if (!box) return;
    box.querySelectorAll('tbody tr').forEach(function (tr) { tr.style.display = !q || tr.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none'; });
  });
});
