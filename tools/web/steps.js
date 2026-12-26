/* The first script of the realm's page (tools/web/pack.js puts it there; the offline build has none). It tells the server that the
   page was opened, later which of a few steps were taken, and sends the errors this browser meets (docs/server/NEWCOMER_STEPS.md).
   Nothing is stored in the browser, nothing says who the visitor is, and nothing here may ever stop the game.
   Our own ads end in utm_content=a or =b: which of them it was goes with the steps. Any other value is not read further.
   Where the visitor came from goes along by name only (server/src/ops/arrival.ts): what our website or the link says (from=,
   utm_source=), else the host of the page before this one, never its address. Not when this page itself sent them away and back
   (online= after an e-mail link or a sign-in elsewhere).
   Kept free of anything a 2020 phone does not know. */
(function () {
  var said = {}, sent = {}, left = 5, NOISE = /ResizeObserver loop|^Script error\.?$|extension:\/\/|AbortError|play\(\) request was interrupted|NotAllowedError/;
  var ad = (/[?&]utm_content=(a|b)(?:&|$)/.exec(location.search) || [])[1];   // the same list as ADS in server/src/ops/steps.ts
  function from() {
    try {
      if (/[?&]online=/.test(location.search)) return undefined;
      var q = (/[?&]from=([^&#]{1,80})/.exec(location.search) || /[?&]utm_source=([^&#]{1,80})/.exec(location.search) || [])[1]; if (q) return decodeURIComponent(q).slice(0, 80);
      var h = (/^[a-z-]+:\/\/([^\/:?#]+)/.exec(document.referrer) || [])[1]; return h && h !== location.hostname ? h.slice(0, 80) : undefined;
    } catch (e) { return undefined; }
  }
  var by = from();
  function post(path, body) { try { fetch(path, { method: 'POST', credentials: 'omit', keepalive: true, headers: { 'content-type': 'application/json', 'x-shardfall': '1' }, body: JSON.stringify(body) }).catch(function () {}); } catch (e) { /* not told */ } }
  function step(s) { if (said[s]) return; said[s] = 1; post('/api/steps', { step: s, ad: ad, from: by }); }
  function error(place, e) {
    try {
      var message = String(e && e.message ? (e.name || 'Error') + ': ' + e.message : e).slice(0, 600), stack = String(e && e.stack || '').slice(0, 3000), k = message + stack.slice(0, 200);
      if (!message || !left || sent[k] || NOISE.test(message + '\n' + stack)) return; sent[k] = 1; left--;
      post('/api/browser-error', { place: String(place).slice(0, 20), message: message, stack: stack, build: 'BUILD_NAME' /* pack.js writes the version here */ });
    } catch (x) { /* not told */ }
  }
  window.SF_STEPS = { step: step, error: error, ad: ad, from: by };
  window.addEventListener('error', function (ev) { if (ev.error || ev.message) error('page', ev.error || ev.message + ' (' + ev.filename + ':' + ev.lineno + ')'); });
  window.addEventListener('unhandledrejection', function (ev) { if (ev.reason instanceof Error) error('promise', ev.reason); });
  /* the game catches much by itself and writes it to the console: the errors in there count too */
  var log = console.error; console.error = function () { for (var i = 0; i < arguments.length; i++) if (arguments[i] instanceof Error) { error('console', arguments[i]); break; } return log.apply(console, arguments); };
  step('open');
})();
