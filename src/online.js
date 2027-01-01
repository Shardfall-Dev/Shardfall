/* ---------- online play (Server Foundation v1): accounts, the online roster and the way into the world ----------
   The title screen offers Play Offline (the single-player game, saved in this browser, exactly as before) and Play Online.
   Online talks to the Shardfall server on the same origin (server/; docs/server/). It never reads or writes the offline save
   (localStorage) and never uploads offline progress: online characters are created by the server from the creator's choices.
   On a static host (GitHub Pages) there is no server: Play Online explains that. */
const ONP = typeof SF_PROTOCOL !== 'undefined' ? SF_PROTOCOL : null;
const ON = { view: 'loading', cfg: null, session: null, realm: 'anniabreen', realms: [], roster: null, account: null, busy: false, msg: '', err: '', confirmDel: null, del: '',
  lobby: null, returnTo: 'roster' };
const onEsc = s => esc(s == null ? '' : s);

/* ---- HTTP: same-origin cookie session; mutations carry the CSRF token and the client header ---- */
const ON_ASK_AGAIN = [400, 1500];
const onBrave = () => !!(navigator.brave && navigator.brave.isBrave);
/* told to the server with the browser's other errors (tools/web/steps.js): which request it was, once each, and how it was lost, nothing
   else. A player who can sign in but gets no further leaves no other trace there (2026-12-27). "At once" is something in the browser that
   stops it, seconds are the line; Brave calls itself Chrome in every other way */
const onLostTold = new Set();
function onUnreached(method, path, ms, other) {
  const what = method + ' ' + path.split('?')[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id'), k = what + (other ? '+' : ''); if (!window.SF_STEPS || onLostTold.has(k)) return; onLostTold.add(k);
  window.SF_STEPS.error('request', `${other ? 'Answered only the older way' : 'No answer to'}${other ? ':' : ''} ${what} (${ms < 100 ? 'at once' : 'after ' + Math.ceil(ms / 1000) + ' s'}${onBrave() ? ', Brave' : ''})`);
}
/* a question asked the older way: what puts itself in front of fetch, or cuts its answer short, may leave this alone */
const onAskOld = (path, h) => new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('GET', path); for (const k in h) x.setRequestHeader(k, h[k]); x.timeout = 15000; x.onerror = x.ontimeout = x.onabort = () => no(new Error('lost')); x.onload = () => ok({ ok: x.status >= 200 && x.status < 300, status: x.status, text: async () => x.responseText }); x.send(); });
async function onApi(method, path, body, extra) {
  const h = { 'x-shardfall': '1', accept: 'application/json' };
  if (body !== undefined) h['content-type'] = 'application/json';
  if (ON.session && ON.session.csrfToken && method !== 'GET') h['x-csrf-token'] = ON.session.csrfToken;
  Object.assign(h, extra || {});
  /* a question that got no answer, or only a piece of one, is asked twice more, the last time the older way: nothing changes by asking
     again. What changes something is sent once */
  let res, j = null, took = 0; const ask = method === 'GET';
  for (let i = 0; ; i++) { const t0 = performance.now(); try {
    res = ask && i === ON_ASK_AGAIN.length ? await onAskOld(path, h) : await fetch(path, { method, headers: h, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
    try { j = JSON.parse(await res.text()); } catch (e) { j = null; if (ask && res.ok) throw e; }
    if (ask && i === ON_ASK_AGAIN.length) onUnreached(method, path, took, true); break; }
  catch (e) {
    if (!i) took = performance.now() - t0; if (ask && i < ON_ASK_AGAIN.length) { await new Promise(r => setTimeout(r, ON_ASK_AGAIN[i])); continue; }
    onUnreached(method, path, took); throw { status: 0, code: 'offline', message: 'Cannot reach the Anniabreen Online server. Check your connection.' }; } }
  if (!res.ok) throw { status: res.status, code: j && j.error && j.error.code || 'http_' + res.status, message: j && j.error && j.error.message || 'The server answered ' + res.status + '.', details: j && j.error && j.error.details };
  if (j && j.csrfToken && ON.session) ON.session.csrfToken = j.csrfToken;
  return j;
}

const ON_AUTH_MSG = { guest_has_account: 'That sign-in already has an account here, so nothing was changed: you are still a guest with your character. Keep it with an email address instead.', beta_code_required: 'This is a closed beta. Enter your beta code below, then sign in again.', beta_full: 'The beta is full right now. No new accounts can be made.', beta_address: 'Several beta accounts were already made from your connection today. Try again tomorrow, or ask us on Discord.', cancelled: 'Sign-in was cancelled.', link_expired: 'That link has expired or was already used. Ask for a new one.', failed: 'Sign-in did not complete. Try again.',
  unavailable: 'The sign-in service is unreachable. Try again shortly.', account_unavailable: 'This account cannot sign in.', account_banned: 'This account is banned. Sign in with your email and password to see why.', account_suspended: 'This account is suspended for now. Sign in with your email and password to see until when and why.', different_account: 'That sign-in belongs to a different account; nothing was linked.',
  open_in_same_browser: 'If you were confirming your email, it is confirmed: sign in below. If your password is not accepted, use “Forgot your password?”. Password reset links must be opened in the browser where you asked for them.', link_invalid: 'That link is not valid any more.',
  choose_password: 'Your email address is confirmed. This address was signed up before, so choose the password for your account now.' };

/* online only (owner, 2026-12-16: "once public server is up - no more singleplayer"): a realm started with ONLINE_ONLY=true
   (production, fly.production.toml) serves this page with the header `Server-Timing: sf-online-only` (and says so in
   /api/config), and the title then offers Play Online only. Read from the page's own response, so nothing is fetched and
   the offline buttons never flash. GitHub Pages, file:// and realms without the flag keep both modes (tests, trailer, staging). */
let ON_ONLY = false;
function onProbeMode() {
  try { const n = performance.getEntriesByType('navigation')[0]; ON_ONLY = !!(n && n.serverTiming && n.serverTiming.some(t => t.name === 'sf-online-only')); } catch (e) { }
}

/* the realm's own page as visitors get it (served in pieces, tools/web/pack.js): they pressed Play now on the site to play online, so
   the title puts Play Online first, somebody who is not signed in is shown the sign-up form (with 'I already have an account' under it), and a first character walks straight
   into the world (2026-12-24: the golden button was the offline game, which nobody meets anyone in). The offline build, Pages and a
   developer's realm keep the title as it was. */
const onHosted = () => SF_ART.remote;

/* ---- entering online play ---- */
async function onOpen(view, note) {
  CCD.screen = 'online'; ON.view = 'loading'; ON.unsure = null; ON.err = ''; ON.msg = note || ''; ccRender();
  try { ON.cfg = await onApi('GET', '/api/config'); }
  catch (e) { ON.view = 'unavailable'; ON.err = e.status === 404 || e.status === 0 || e.status === 405 ? '' : e.message; return ccRender(); }
  await onRefreshSession(); if (ON.unsure) return onStuck();
  if (typeof GUEST === 'object') GUEST.open = false;
  if (view && (view !== 'roster' && view !== 'account' || ON.session)) ON.view = view;
  else ON.view = ON.session ? (ON.session.kind === 'recovery' ? 'reset' : 'roster') : onHosted() && !onKnown() ? 'register' : 'signin';
  if (!view && ON.session) sfStep('back'); if (ON.view === 'register') sfStep('form');
  if (ON.view === 'roster') return onLoadRoster();
  if (ON.view === 'account') return onLoadAccount();
  ccRender(onFocusFor());
}
async function onRefreshSession() { try { const s = await onApi('GET', '/api/session'); ON.known = !!s.known; ON.session = s.authenticated ? s : null; ON.unsure = null; if (typeof GUEST === 'object') GUEST.lost = ''; } catch (e) { if (e.status === 401) { ON.session = null; ON.unsure = null; } else ON.unsure = e; } }
/* unsure: the server did not say whether this browser is signed in (a 401 does say: it is not). That is not "signed out": the sign-in form shown in its place sent
   a player round in a circle, each sign-in accepted and the next question lost (2026-12-27) */
function onStuck() { ON.view = 'unavailable'; ON.err = ''; ON.busy = false; ccRender(); }
const onLostHint = () => 'something between you and the server may be stopping it: try without a VPN, a blocker or other browser extensions' + (onBrave() ? ', turn Shields off for this page (the lion beside the address)' : '') + ', or try another browser.';
const onStuckHtml = () => `<p>${ON.unsure ? 'The Anniabreen Online server did not answer when the game asked who you are.' : 'The Anniabreen Online server cannot be reached right now.'} If you have just made an account or signed in, you do not need to do that again.</p>
    <p>Try again in a moment. If it stays like this, ${onLostHint()}</p>
    <div class="ccmenu">${ccBtn('on-again', 'Try again', {}, 'pri big')}${ccBtn('on-home', 'Back to the title', {})}</div>`;
/* no field takes the focus on a touch screen: the keyboard would open over the form and hide its button (phone test 12-23) */
const onFocusFor = () => window.matchMedia && matchMedia('(pointer: coarse)').matches ? null : ({ signin: '#on-email', register: '#on-email', forgot: '#on-email', reset: '#on-pw' })[ON.view] || null;
/* links back from email and provider sign-in land on /?online=… — open the matching screen, then clean the address bar */
function onBootFromUrl() {
  let q; try { q = new URLSearchParams(location.search); } catch (e) { return false; }
  const st = q.get('online'); if (!st) return false; ON.left = st === 'left';
  const err = q.get('auth_error'), notice = q.get('auth_notice'), linked = q.get('linked');
  try { const u = new URL(location.href); ['online', 'auth_error', 'auth_notice', 'linked', 'reauth'].forEach(k => u.searchParams.delete(k)); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { }
  const note = err ? '' : notice ? ON_AUTH_MSG[notice] || '' : st === 'kept' ? ON_KEPT : st === 'verified' ? 'Your email address is confirmed. Welcome to Anniabreen Online.' : linked ? 'Sign-in method linked.' : '';
  onOpen({ kept: 'roster', verified: 'roster', roster: 'roster', left: 'roster', reset: 'reset', account: 'account', signin: 'signin' }[st] || 'signin', note).then(() => { if (err) { ON.err = onAuthMsg(err); ON.betaAsk = err === 'beta_code_required'; ccRender(); } });
  return true;
}

const ON_KEPT = 'Your character is yours to keep, with everything on it. Sign in the same way next time.';
/* the server knows this browser from an account with an email (its sf_known cookie, server/src/auth/guests.ts): signed out, or with
   the guest character kept from another device, its player meets the sign-in first, not "Play now" and a second, empty character
   (bug hunt 2026-12-26). Nothing is stored by the page */
const onKnown = () => !!ON.known;
async function onLoadRoster() {
  ON.view = 'roster'; ON.busy = true; ccRender();
  try { const r = await onApi('GET', '/api/realms'); ON.realms = r.realms; if (!ON.realms.some(x => x.id === ON.realm) && ON.realms[0]) ON.realm = ON.realms[0].id;
    ON.roster = await onApi('GET', `/api/realms/${encodeURIComponent(ON.realm)}/characters`); }
  catch (e) { if (e.status === 401) { ON.session = null; ON.view = 'signin'; ON.err = 'Your session ended. Please sign in again.'; } else ON.err = e.message; }
  ON.busy = false; ccRender(); onDrawPortraits();
  if (ON.session && ON.roster && ON.roster.characters && ON.roster.characters.length) onAhead();
}
/* the world is built while the player looks at the characters, a step at a time, so Play has less to wait for */
let onWorldReady = null;   // the tiles are painted and the realm check is worked out too, so entering has less to do in one go; good for the first entry only
function onAhead() { return worldAhead(() => !!(ON.lobby && ON.lobby.status === 'art')).catch(e => console.error('world', e)).then(async () => {
  for (const c of ['wild'].concat(hwOn() ? ['winter', 'winter2'] : [])) if (ENV_ATLAS[c] && !ENVI[c] && !ENVQ[c]) envWant(c, { count: true });   // the ground asks for these too: in now, or the whole of it is drawn twice
  if (P || onWorldReady || !worldStep.done) return; const rest = () => new Promise(r => setTimeout(r, 0)); await rest(); if (P) return; buildTiles(); buildMini(); await rest(); if (P) return;
  const shut = DOORS.filter(d => !d.open), src = onWorldSource(); for (const d of shut) setDoor(d, false);   // it opens every door; an offline game may still start in this tab
  const world = SF_COLLISION.makeWorld(src); const steps = SF_COLLISION.hashSteps(world); let r; do { await rest(); if (P) return; r = steps.next(); } while (!r.done); onWorldReady = { world, hash: r.value }; }); }
async function onLoadAccount() {
  ON.view = 'account'; ON.busy = true; ccRender();
  try { ON.account = await onApi('GET', '/api/account'); } catch (e) { if (e.status === 401) { ON.session = null; ON.view = 'signin'; } ON.err = e.message; }
  ON.busy = false; ccRender();
}

/* ---- the creator, reused: same wizard, same validator; the server makes the character ---- */
function onNewCharacter() {
  CCD.online = true; CCD.screen = 'wiz'; CCD.step = 0; CCD.name = ''; CCD.look = CR.defaultLook('male'); CCD.town = 'abeerdoom';   /* standing decision: Abeerdoom is every new character's start (playtest 2026-12-11: online defaulted to the Quay) */ CCD.err = ''; CCD.tried = false; CCD.replace = false; CCD.creating = false;
  ccSetTemplate('swordsman'); ccRender('#ccn'); snd('ui.page');
}
async function onCreateFromWizard(payload) {
  if (CCD.creating) return false; CCD.creating = true; CCD.err = ''; ccRefreshNav();
  const key = (crypto.randomUUID && crypto.randomUUID()) || null, first = onHosted() && !!ON.roster && !((ON.roster.characters || []).length);
  try {
    const r = await onApi('POST', `/api/realms/${encodeURIComponent(ON.realm)}/characters`, payload, key ? { 'idempotency-key': key } : {});
    CCD.creating = false; CCD.online = false; CCD.screen = 'online';
    ON.msg = `${r.character.name} has been created on ${ON.roster && ON.roster.realm ? ON.roster.realm.name : 'the realm'}.` + (r.notes && r.notes.length ? ' ' + r.notes.join(' ') : '');
    await onLoadRoster(); if (first && ON.view === 'roster') onPlay(r.character.id); return true;
  } catch (e) {
    CCD.creating = false;
    if (e.status === 401) { CCD.online = false; CCD.screen = 'online'; ON.session = null; ON.view = 'signin'; ON.err = 'Your session ended. Sign in again; your choices were not saved.'; ccRender(); return false; }
    CCD.err = e.message; if (/^name_/.test(e.code || '') || /^That name /.test(e.message || '')) { CCD.step = 0;   /* taken, kept or reserved: back to the name, not left on the last page */
      ccRender('#ccn'); const n = $('#ccn-err'); if (n) n.textContent = e.message; } else ccRenderStep(); return false;
  }
}
function onLeaveWizard() { CCD.online = false; CCD.screen = 'online'; onLoadRoster(); }

/* ---- the lobby: one authenticated WebSocket and the server's snapshot. Players are never told how many others are here (owner, 2026-12-25) ---- */
function onPlay(id) {
  const ch = ON.roster && ON.roster.characters.find(c => c.id === id); if (!ch || !ONP) return;
  onLobbyClose(true);
  ON.lobby = { id, ch, character: null, presence: new Map(), status: 'connecting', note: '', rtt: null, tick: null, seq: 0, tries: 0, ws: null, timer: 0, pingT: 0, stop: false, joinedAt: 0 };
  ON.view = 'lobby'; ON.msg = ''; ON.err = ''; ccRender();
  /* the world is built and the pictures every first screen needs are in before the character is, so nobody stands in the world behind a loading bar */
  const L = ON.lobby; if (ENVOK && worldStep.done) return onConnect(); L.status = 'art'; onLobbyPaint();
  const t = setInterval(() => { if (ON.lobby !== L || L.stop || L.status !== 'art') { clearInterval(t); return; } const b = $('#onartbar'), s = SF_ART.st, k = Math.round(100 * (SF_ART.remote ? (s.got + WORLD_AT) / Math.max(1, s.want + WORLD_STEPS) : WORLD_AT / WORLD_STEPS)); if (b) { b.style.width = k + '%'; $('#onartpc').textContent = k + ' %'; } }, 100);
  Promise.all([SF_ART.remote ? ENV_FIRST : null, onAhead()]).then(() => { if (ON.lobby === L && !L.stop && L.status === 'art') onConnect(); });
}
/* release compatibility (MP-01-02): the page says which rules it was built from (SF_RELEASE, written into the build by
   build.sh); the server refuses a different one at hello, and the page checks the welcome too, so neither sends a gameplay command */
const ON_ADDRESS = 'Too many players are connected from your address right now (a shared mobile, school or office network can do this). Try again in a few minutes.';
const ON_GUESTS_FULL = 'Every guest place in the world is taken right now. Your character is safe: try again in a few minutes, or add your email and come in as a player.';
const ON_UPDATE = 'This page is out of date. Reload the page to get the current version of the game.';
function onRelease() { return typeof SF_RELEASE === 'object' && SF_RELEASE ? { release: { build: SF_RELEASE.build, rules: SF_RELEASE.rules } } : {}; }
function onReleaseOk(r) { return !(r && typeof SF_RELEASE === 'object' && SF_RELEASE) || (r.rules === SF_RELEASE.rules && r.protocol === SF_RELEASE.protocol); }
function onConnect() {
  const L = ON.lobby; if (!L || L.stop) return;
  L.status = L.tries ? 'reconnecting' : 'connecting'; onLobbyPaint();
  let ws; try { ws = onSocket(); } catch (e) { return onRetry(); }
  onTake(L, ws);
}
const onSocket = () => new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
/* ws is the page's connection from here on: just begun, or a spare that is through already (onSpare) */
function onTake(L, ws) {
  const hello = () => { L.probeAt = performance.now(); ws.send(JSON.stringify({ v: ONP.PROTOCOL_VERSION, type: 'hello', id: 'hello', p: Object.assign({ characterId: L.id }, onRelease()) })); };
  L.ws = ws; L.seq = 0; L.resyncing = false; L.probeAt = 0; L.pingAt = 0; L.heardAt = L.tickAt = L.takenAt = performance.now();
  ws.onerror = null; if (ws.readyState === 1) hello(); else ws.onopen = hello;
  ws.onmessage = ev => {
    if (ON.lobby !== L || L.ws !== ws) return; L.heardAt = performance.now(); const r = ONP.parseServer(ev.data); if (!r.ok) return; const m = r.msg;
    // a gap in the server's numbering: ask once for the live state again; until the snapshot comes, later gaps ask nothing more (SF-QA-015/022)
    if (typeof m.seq === 'number') { if (L.seq && m.seq !== L.seq + 1 && L.character && !L.resyncing) { L.resyncing = true; L.resyncs = (L.resyncs || 0) + 1; ws.send(JSON.stringify({ v: ONP.PROTOCOL_VERSION, type: 'resync', p: {} })); } L.seq = m.seq; }
    if (m.type === 'snapshot') { L.resyncing = false; if (m.p.live) { m.p.character = Object.assign({}, L.character, m.p.character); if (ONW && m.p.you) owResync(m.p); } }
    if (m.type === 'welcome' || m.type === 'snapshot') { L.character = m.p.character; L.tick = m.p.tick; L.presence = new Map((m.p.presence || []).map(x => [x.characterId, x])); L.status = 'connected'; L.tries = 0; L.note = m.p.notice || L.note; if (m.type === 'welcome' && !onReleaseOk(m.p.release)) { L.stop = true; L.status = 'ended'; L.note = ON_UPDATE; try { ws.close(1000, 'release mismatch'); } catch (e) { } } else if (m.type === 'welcome') { L.joinedAt = Date.now(); L.welcomes = (L.welcomes || 0) + 1; L.resumed = !!m.p.resumed; if (ONW) owResume(m.p); else if (m.p.world && !owEnter(L, m.p)) { L.stop = true; L.status = 'ended'; try { ws.close(1000, 'world mismatch'); } catch (e) { } } if (ONW) guestWelcome(); } }
    else if (m.type === 'state' || m.type === 'actor.enter' || m.type === 'actor.leave' || m.type === 'combat' || m.type === 'gain' || m.type === 'inv' || m.type === 'remains' || m.type === 'counter' || m.type === 'door' || m.type === 'gather' || m.type === 'craft' || m.type === 'chest' || m.type === 'tiles' || m.type === 'fixture' || m.type === 'folk' || m.type === 'trade') { if (ONW) owMessage(m); return; }   // playtest 2026-12-11: fixture, folk and trade were dropped here (owMessage handles them)
    else if (m.type === 'presence.join') L.presence.set(m.p.character.characterId, Object.assign({ connected: true }, m.p.character));
    else if (m.type === 'presence.leave') L.presence.delete(m.p.characterId);
    else if (m.type === 'notice' && m.p.from === 'account') { if (ONW) guestKept(m.p.text); else onRefreshSession(); }
    else if (m.type === 'notice') { L.notices = (L.notices || []).concat([m.p.text]).slice(-5); if (ONW) log((m.p.from === 'realm' ? '' : 'Game Master: ') + m.p.text, '#ffd27a', m.p.from === 'realm' ? '' : 'gm'); }
    else if (m.type === 'say') { if (typeof chatHear === 'function') chatHear(m.p); }
    else if (m.type === 'pong') { if (typeof m.p.t === 'number') { L.rtt = Math.round(performance.now() - m.p.t); L.rtts = (L.rtts || []).concat([L.rtt]).slice(-6); if (ONW) owAnswered(ONW, m.p.t); } L.tick = m.p.tick; }
    else if (m.type === 'kicked') { L.stop = true; L.status = 'ended'; L.note = ({ taken_over: 'This character was opened in another window or device.', another_character: 'Another of your characters joined this realm.', session_ended: 'You were signed out.', character_deleted: 'This character was deleted.', account_closed: 'This account was closed.', server_restart: 'The server is restarting. You will be back in a moment.', gm_kick: 'A Game Master removed you from the realm.', banned: m.p.text || 'This account is banned.', suspended: m.p.text || 'This account is suspended.' })[m.p.reason] || 'Disconnected by the server.'; if (m.p.reason === 'server_restart') { L.stop = false; L.status = 'reconnecting'; if (ONW) log(L.note, '#ffd27a'); } }   // a restart is not the end: the close that follows reconnects, so no Disconnected window
    else if (m.type === 'error' && m.id === 'hello' && m.p.code === 'try_later') { L.status = 'reconnecting'; L.note = m.p.message; try { ws.close(1000, 'try later'); } catch (e) { } }   // a character still being saved, a database away, a server moving: the close that follows tries again
    else if (m.type === 'error' && m.id === 'hello') { L.stop = true; L.status = 'ended'; L.note = m.p.message; }
    else if (m.type === 'error' && m.p && m.p.code === 'muted') { if (ONW) log(m.p.message, '#ff9a7a'); }   // PL-11-01: a muted player is told why nobody hears them
    else if (m.type === 'error' && m.p && ONW) owErrorSaid(ONW, m.p);
    if (ONW) { if (L.status === 'ended') owEnded(L.note); else owBar(); return; }
    onLobbyPaint();
  };
  ws.onclose = ev => {
    if (ON.lobby !== L || L.ws !== ws) return; L.ws = null;
    if (ev.code === ONP.CLOSE.UNAUTHORIZED || ev.code === 1006 && !L.character && L.tries > 2) { L.stop = true; L.status = 'ended'; L.note = L.note || 'Could not connect. Your session may have ended.'; }
    if ([ONP.CLOSE.FORBIDDEN, ONP.CLOSE.TAKEN_OVER, ONP.CLOSE.SESSION_ENDED, ONP.CLOSE.PROTOCOL, ONP.CLOSE.TOO_MANY].includes(ev.code)) L.stop = true;
    if (ev.code === ONP.CLOSE.TOO_MANY) L.note = /guests/.test(ev.reason) ? ON_GUESTS_FULL : /account/.test(ev.reason) ? 'This account is already connected in too many windows. Close one and try again.' : ON_ADDRESS;
    if (L.stop) { L.status = 'ended'; onSpareOff(L); if (ONW) owEnded(L.note || 'Disconnected.'); else onLobbyPaint(); return; }
    if (ONW) { owCut(ONW); owBar(); }
    if (ev.code === ONP.CLOSE.TRY_LATER && ev.reason === 'server full') return onLine(L);
    if (!onSpareIn(L)) onRetry();
  };
  clearInterval(L.pingT); L.pingT = setInterval(() => onWatch(L), ON_WATCH_MS);
}
/* MP-03-04: a connection that has gone quiet. A phone that changes network (Wi-Fi to mobile data) or wakes from the
   background can keep a socket the browser still calls open while nothing reaches either end any more. The page pings every
   5 s; a ping that hears nothing back (no pong, no state, nothing) within ON_DEAD_MS means the socket is dead: it is
   dropped and the page reconnects (the server resumes the character, or takes over its old socket). After timers were
   paused (a frozen or background page) the clock is not trusted: the page probes afresh instead of judging the gap.
   A bad line (2026-12-23): six seconds of standing still is long, and most silences on mobile data end by themselves, so the
   connection is not given up sooner; a second one is tried beside it. The server speaks at least once a second, so after ON_QUIET_MS
   of silence (ON_WOKE_MS just after the phone woke or changed network) the page opens a spare. If the old connection speaks first,
   the spare is dropped and nothing happened. If the spare is through and the old one is still silent, the page moves over to it
   and the server closes the old one (its usual takeover: one connection a character, as always). */
const ON_WATCH_MS = 500, ON_PING_MS = 5000, ON_DEAD_MS = 6000, ON_PAUSED_MS = 3000, ON_QUIET_MS = 2500, ON_WOKE_MS = 1200, ON_WEAK_MS = 1500, ON_OPEN_MS = 4000;
const onQuiet = (L, now) => now - Math.max(L.heardAt || 0, L.wokeAt || 0) - Math.min(L.rtt || 0, 1000);
function onWatch(L) {
  const now = performance.now(), gap = now - (L.tickAt || now); L.tickAt = now;
  const ws = L.ws; if (ON.lobby !== L) return; if (gap > ON_PAUSED_MS) L.wokeAt = now; if (ONW) owNet(L);
  if (!ws || !L.character) return;
  /* an attempt that hangs: its first packet was lost while the line was away, and the browser tries that again ever more slowly */
  if (ws.readyState === 0 && gap < ON_PAUSED_MS && now - L.takenAt > ON_OPEN_MS + 2000 * Math.min(4, L.tries)) return onDead(L, ws);
  if (ws.readyState !== 1) return;
  if (gap > ON_PAUSED_MS) return onProbe(L, true);
  if (L.status === 'connected' && !document.hidden && onQuiet(L, now) > (now - (L.wokeAt || -1e9) < 8000 ? ON_WOKE_MS : ON_QUIET_MS)) onSpare(L, now);
  if (L.probeAt && L.heardAt < L.probeAt && now - L.probeAt > ON_DEAD_MS) return onDead(L, ws);
  if (now - (L.pingAt || 0) >= ON_PING_MS) onProbe(L, false);
}
function onProbe(L, fresh) {
  const ws = L.ws; if (!ws || ws.readyState !== 1) return; const now = performance.now();
  if (fresh || !L.probeAt || L.heardAt >= L.probeAt) L.probeAt = now;   // the oldest ping still unanswered is the one judged
  L.pingAt = now; try { ws.send(JSON.stringify({ v: ONP.PROTOCOL_VERSION, type: 'ping', p: { t: now } })); } catch (e) { }
}
function onDead(L, ws) {
  L.dead = (L.dead || 0) + 1; ws.onmessage = null; ws.onclose = null; ws.onerror = null; ws.onopen = null; try { ws.close(1000, 'no answer'); } catch (e) { }
  L.ws = null; L.probeAt = 0; if (ONW) { owCut(ONW); owBar(); }
  if (!onSpareIn(L)) onRetry(L.tries === 0);
}
function onSpare(L, now) {
  if (L.spare || now - (L.spareAt || -1e9) < 5000) return;
  let s; try { s = onSocket(); } catch (e) { return; } L.spare = s; L.spareAt = now;
  s.onclose = s.onerror = () => { if (L.spare === s) L.spare = null; };
  s.onopen = () => setTimeout(() => {   // a moment more for the old one: the line may only just be back for both
    if (L.spare !== s) return; const old = L.ws;
    if (ON.lobby !== L || L.stop || !old || L.heardAt > now) return onSpareOff(L);
    L.moved = (L.moved || 0) + 1; onDead(L, old);
  }, 300);
}
function onSpareOff(L) { const s = L.spare; L.spare = null; if (s) { s.onopen = s.onclose = s.onerror = null; try { s.close(1000, 'spare'); } catch (e) { } } }
/* the old connection is gone: the spare, through or still on its way, takes its place */
function onSpareIn(L) {
  const s = L.spare; L.spare = null; if (!s || s.readyState > 1 || L.stop) return false;
  L.tries = 1; L.status = 'reconnecting'; s.onclose = null; onTake(L, s); if (ONW) owBar(); return true;
}
/* ---- the waiting line of a full realm (docs/server/WAITING_LINE.md) ---- a page refused "server full" takes a place in the line, asks
   again when the server says (every few seconds at the front, a minute far back) and connects by itself when it is its turn. The place
   is the account's: another page, a reload or a dropped connection finds it again while the server keeps it (3 minutes). */
const ONLINE_TITLE = typeof document !== 'undefined' ? document.title : '';
async function onLine(L) {
  if (ON.lobby !== L || L.stop) return;
  const Q = L.line || (L.line = { ticket: null, at: null, first: 0, asking: false }); if (Q.asking) return;
  if (L.status !== 'waiting') { L.status = 'waiting'; onLinePaint(L); }
  Q.asking = true; clearTimeout(L.timer); let r = null, after = 0;
  try { r = await onApi('POST', Q.ticket ? '/api/line/poll' : '/api/line/join', Q.ticket ? { ticket: Q.ticket } : {}); Q.lost = false; }
  catch (e) {
    if (e.status === 404 && Q.ticket) { Q.ticket = null; Q.first = 0; after = 200; }   // the place lapsed, or the server started anew: a new one
    else if (e.status === 401) { L.stop = true; L.status = 'ended'; L.note = 'Your session ended. Please sign in again.'; }
    else { if (e.code === 'bad_csrf') await onRefreshSession(); Q.lost = true; after = 5000 + Math.random() * 3000; }
  } finally { Q.asking = false; }
  if (ON.lobby !== L) return;
  if (L.stop) { onLineDone(L); if (L.status === 'ended') { if (ONW) owEnded(L.note); else onLobbyPaint(); } return; }
  if (r && r.ticket) Q.ticket = r.ticket;
  if (r && (r.state === 'go' || r.state === 'come')) {   // come: a place is kept for this player (still in the world, or a Game Master)
    Q.at = null; Q.go = true; onLinePaint(L); onLineDone(L);
    if (r.state === 'go') { L.tries = 0; return onConnect(); }
    L.tries++; L.timer = setTimeout(onConnect, 2000 + Math.random() * 1000); return;
  }
  if (r && (r.state === 'address' || r.state === 'guests')) { L.stop = true; L.status = 'ended'; L.note = r.state === 'guests' ? ON_GUESTS_FULL : ON_ADDRESS; onLineDone(L); if (ONW) owEnded(L.note); else onLobbyPaint(); return; }
  if (r) {
    Q.go = false; Q.why = r.state;
    if (r.state === 'wait') { Q.at = r; if (r.place > Q.first) Q.first = r.place; after = r.every * (.9 + Math.random() * .1); }
    else { Q.at = null; after = 15000 + Math.random() * 10000; }   // playing in another window, or no room in the line either
  }
  onLinePaint(L); onLineAwake(L); onLineTimer(L, after);
}
/* the next question. A browser slows a hidden page's own timers to one a minute, and a line is what people leave in the background: a
   worker's timer is not slowed */
let ONQ_W;
function onLineTimer(L, ms) {
  clearTimeout(L.timer); const n = L.line.n = (L.line.n || 0) + 1, go = () => { if (L.line && L.line.n === n && L.status === 'waiting') onLine(L); };
  L.timer = setTimeout(go, ms);
  if (ONQ_W === undefined) { try { ONQ_W = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(0),e.data)'], { type: 'text/javascript' }))); } catch (e) { ONQ_W = null; } }
  if (ONQ_W) { ONQ_W.onmessage = go; ONQ_W.onerror = () => { ONQ_W = null; }; ONQ_W.postMessage(ms); }
}
/* a phone that puts its screen out stops the page, and its place would be lost: the screen stays on while the line is in front */
async function onLineAwake(L) {
  if (L.awake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { const k = L.awake = await navigator.wakeLock.request('screen'); k.addEventListener('release', () => { if (L.awake === k) L.awake = null; }); if (L.status !== 'waiting') onLineDone(L); } catch (e) { L.awake = null; }
}
function onLineDone(L) { document.title = ONLINE_TITLE; const k = L.awake; L.awake = null; try { if (k && k.release) k.release(); } catch (e) { } }
function onLineLeave(L) {   // left on purpose: the place goes to the next one
  const Q = L.line; onLineDone(L); if (!Q || !Q.ticket || L.status !== 'waiting') return;
  try { fetch('/api/line/leave', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'x-shardfall': '1', 'content-type': 'application/json' }, body: JSON.stringify({ ticket: Q.ticket }) }).catch(() => { }); } catch (e) { }
  Q.ticket = null;
}
function onLinePaint(L) { const p = L.line && L.line.at && L.status === 'waiting' ? L.line.at.place : 0; document.title = p ? `(${p}) ${ONLINE_TITLE}` : ONLINE_TITLE; if (ONW) owBar(); else onLobbyPaint(); }
const onMany = (n, one, many) => `${Number(n).toLocaleString('en')} ${n === 1 ? one : many}`;
function onLineHtml(L, leave) {
  const Q = L.line || {}, a = Q.at, far = a && Q.first > 1 ? Math.min(1, Math.max(0, 1 - (a.place - 1) / Q.first)) : a ? .9 : 0;
  const eta = a && a.eta ? a.eta >= 120 ? `about ${Math.round(a.eta / 60)} hours` : a.eta >= 60 ? 'about an hour' : `about ${onMany(a.eta, 'minute', 'minutes')}` : '';
  const head = Q.go ? '<p class="onlnext">It is your turn. The gates are opening…</p>'
    : a ? `<p class="onlplace"><span>Your place in line</span><b>${Number(a.place).toLocaleString('en')}</b><span>${a.place === 1 ? 'You are next.' : onMany(a.place - 1, 'traveller is', 'travellers are') + ' ahead of you.'}</span></p>`
    : `<p class="onlnext">${Q.why === 'playing' ? 'This account is already playing in another window or on another device. Close it there and you can come in here.' : Q.why === 'closed' ? 'The waiting line is full as well. This page keeps trying for a place in it.' : 'Finding your place in line…'}</p>`;
  const news = Q.lost ? 'The server did not answer. Asking again; your place is kept.' : a ? (a.entered ? `The line is moving: ${onMany(a.entered, 'traveller', 'travellers')} went in during the last 10 minutes.` : 'You go in as soon as someone leaves the realm.') + (eta ? ` Your turn is in <b>${eta}</b> at this pace.` : '') : '';
  return `<div class="onl">${head}<div class="onlroad" aria-hidden="true"><i style="width:${Math.round((Q.go ? 1 : far) * 100)}%"></i><svg viewBox="0 0 64 60"><path d="M2 60V14h4v4h4v-4h4v4h4v-4h4v14h20V14h4v4h4v-4h4v4h4v-4h4v46z"/><path class="d" d="M23 60V46a9 9 0 0 1 18 0v14z"/></svg></div>
    <p class="onlnews" role="status">${news}</p>${a ? `<p class="ccnote">You go in by yourself when it is your turn. Keep this page open: if it closes or drops, your place is kept for ${onMany(Math.round(a.hold / 60000) || 1, 'minute', 'minutes')}.</p>` : ''}${leave}</div>`;
}
/* back on the network, or back in front: a reconnect waiting out its back-off goes now, and a connection that looks open is probed.
   An attempt made while the network was away may still be hanging: it is dropped for a new one, or its failure would start the
   back-off again. The back-off starts from its shortest: what failed before says nothing about the network that is back. */
function onWake() {
  const L = ON.lobby; if (!L || L.stop) return;
  if (L.status === 'waiting') { onLine(L); return; }
  if (L.status === 'reconnecting' && (!L.ws || L.ws.readyState === 0)) {
    const old = L.ws; L.ws = null; if (old) { old.onopen = old.onmessage = old.onclose = null; try { old.close(); } catch (e) { } }
    clearTimeout(L.timer); L.tries = 1; onConnect(); return;
  }
  L.tickAt = L.wokeAt = performance.now(); onProbe(L, true);
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', onWake);
  window.addEventListener('offline', () => { const L = ON.lobby; if (L && !L.stop && L.ws) { L.tickAt = performance.now(); onProbe(L, true); } });   // the old socket is likely gone: find out within ON_DEAD_MS
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') onWake(); });
  window.addEventListener('pageshow', ev => { if (ev.persisted) onWake(); });
}
/* overhead chat (v0.59): when the game is connected to the realm, a spoken line goes to the server, which cleans it, rate limits it and
   sends it back to everyone in range, you included (game.js chatHear shows it). Not connected: false, and game.js shows it locally. */
if (typeof CHAT !== 'undefined') CHAT.net = t => { if (!ONP) return false; if (typeof ONW !== 'undefined' && ONW) return owSend('say', { t }); const L = ON.lobby; if (!L || !L.ws || L.ws.readyState !== 1 || !L.character) return false; L.ws.send(ONP.cleanJson(JSON.stringify({ v: ONP.PROTOCOL_VERSION, type: 'say', p: { t } }))); return true; };
/* soon: a connection found dead (this page's line, not the server) is tried again almost at once. In the world the wait stays under
   six seconds: a player on a bad line stands there attackable, and one attempt in six seconds costs the server nothing */
function onRetry(soon) {
  const L = ON.lobby; if (!L || L.stop) return; L.tries++; L.status = 'reconnecting'; onLobbyPaint(); if (ONW) owNet(L); clearTimeout(L.timer);
  L.timer = setTimeout(onConnect, soon ? 100 + Math.random() * 200 : Math.min(ONW ? 5000 : 15000, 500 * 2 ** Math.min(5, L.tries)) + Math.random() * (L.tries > 3 ? 1000 : 300));
}
function onLobbyClose(quiet) { const L = ON.lobby; if (!L) return; if (quiet) onLineDone(L); else onLineLeave(L); L.stop = true; onSpareOff(L); clearTimeout(L.timer); clearInterval(L.pingT); try { if (L.ws) L.ws.close(1000, 'leave'); } catch (e) { } ON.lobby = null; if (!quiet) onLoadRoster(); }

/* ---- markup ---- */
/* A phone's keyboard must not help where the exact letters matter (owner on an iPhone, 2026-12-23: the beta code field switched
   every next letter to capitals): e-mail and password fields never capitalise, correct or spell-check; ON_KB is the same for
   the text fields that take a code or an exact name. */
const ON_KB = 'autocapitalize="none" autocorrect="off" spellcheck="false"', ON_KB_NAME = 'autocorrect="off" spellcheck="false"';
const onField = (id, label, type, extra) => `<div class="ccfield"><label class="cclab" for="${id}">${label}</label><input id="${id}" name="${id}" type="${type}" ${type === 'email' || type === 'password' ? ON_KB + ' ' : ''}${extra || ''}></div>`;
/* a new password is typed once, and can be looked at instead of typed twice (2026-12-25) */
const onNewPwField = (id, label) => `<div class="ccfield"><label class="cclab" for="${id}">${label} <span class="ccnote">(at least 10 characters)</span></label><span class="onpw"><input id="${id}" name="${id}" type="password" ${ON_KB} autocomplete="new-password" required minlength="10" maxlength="72"><button type="button" class="ccb sm" data-c="on-showpw" data-for="${id}" aria-controls="${id}" aria-label="Show the password">Show</button></span></div>`;
function onShowPw(d) {
  const el = document.getElementById(d.for), b = document.querySelector(`[data-c=on-showpw][data-for="${d.for}"]`); if (!el || !b) return;
  const show = el.type === 'password'; el.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', (show ? 'Hide' : 'Show') + ' the password');
}
/* closed beta (server/src/auth/beta.ts, docs/server/BETA_CODE.md): one shared code, typed once by a new player. Shown on Create an account,
   and on Sign in only after the server says this sign-in has no game account yet. The server keeps the rule; this only asks. */
const onBetaOn = () => !!(ON.cfg && ON.cfg.beta), onBetaFull = () => onBetaOn() && !ON.cfg.beta.open;
const onBetaCode = () => !(ON.cfg && ON.cfg.beta && ON.cfg.beta.code === false);   // false: the server asks for no code, only the tick
const onAuthMsg = c => c === 'beta_code_required' && !onBetaCode() ? 'Tick the box below (16 or older, characters are wiped before launch), then sign in again.' : ON_AUTH_MSG[c] || ON_AUTH_MSG.failed;
function onBetaHtml() {
  if (!onBetaOn()) return ''; const b = ON.betaVal || {};
  return `${onBetaCode() ? onField('on-beta', 'Beta code', 'text', `autocomplete="off" ${ON_KB} maxlength="100" required value="${onEsc(b.code || '')}"`) : ''}
    <label class="ccchk onbeta"><input type="checkbox" id="on-betaok"${b.ok ? ' checked' : ''}> <span>I am <b>16 or older</b>, and I understand this is a test: <b>all characters and everything they own are wiped before launch</b>.</span></label>
    <p class="ccnote onkeep"><b>Yours to keep:</b> play a character in the beta and, at launch, its name is still yours, with a beta cape and the title ${onEsc(SF.CREATION.HONOURS.beta)}. We know you by your confirmed email, so use the same one then.</p>`;
}
async function onBetaSend(may) {   // nothing to do when the code is not asked for on this screen; may: an empty one is fine (someone else, with an account, signs in here)
  const ok = document.getElementById('on-betaok'), el = document.getElementById('on-beta'); if (!ok || may && !(el ? el.value.trim() : ok.checked)) return;
  ON.betaVal = { code: el ? el.value.trim() : '', ok: ok.checked };
  if (el && !ON.betaVal.code) throw { message: 'Enter your beta code.', at: 'on-beta' };
  if (!ON.betaVal.ok) throw { message: 'Tick the box to go on: you must be 16 or older, and characters are wiped before launch.', at: 'on-betaok' };
  try { await onBetaPass(ON.betaVal.code); } catch (e) { if (e.code === 'beta_code_wrong') e.at = 'on-beta'; if (e.code === 'beta_full') { ON.cfg.beta.open = false; ON.betaAsk = false; } throw e; }
}
const onBetaPass = code => onApi('POST', '/api/auth/beta', code ? { code, accept: true } : { accept: true });
const ON_PROV_NAME = { google: 'Google', apple: 'Apple', discord: 'Discord' };
const onProvQuery = keep => { const f = sfFrom().from, q = [keep ? 'keep=1' : '', f ? 'from=' + encodeURIComponent(f) : ''].filter(Boolean).join('&'); return q && onEsc('?' + q); };
function onProvidersHtml() {
  const p = ON.cfg && ON.cfg.providers || {}; const b = [], q = onProvQuery(guestNow() && ON.view === 'register');   // a guest who keeps the character that way
  if (p.google) b.push(`<a class="ccb onprov" href="/api/auth/oauth/google${q}" data-c="on-prov" data-p="google">Continue with Google</a>`);
  if (p.apple) b.push(`<a class="ccb onprov onapple" href="/api/auth/oauth/apple${q}" data-c="on-prov" data-p="apple">Sign in with Apple</a>`);
  if (p.discord) b.push(`<a class="ccb onprov ondiscord" href="/api/auth/oauth/discord${q}" data-c="on-prov" data-p="discord">Continue with Discord</a>`);
  return b.length ? `<div class="onor"><span>or</span></div><div class="ccmenu">${b.join('')}</div>` : '';
}
const onBanner = () => `${ON.msg ? `<p class="onmsg" role="status">${onEsc(ON.msg)}</p>` : ''}${ON.err ? `<p class="onerr" role="alert">${onEsc(ON.err)}</p>` : ''}`;
function onFrame(title, body, wide) {
  const auth = !wide, cls = auth ? ' auth' : ON.view === 'roster' ? ' wide roster' : ' wide';
  return `<div class="onwrap${cls}"><header class="ontop"><button type="button" class="ccb sm" data-c="on-home">← Title</button><b class="ccmark">Anniabreen Online</b><span class="onmode">Online</span>
    ${ON.session && ON.view !== 'reset' ? `<span class="onsp"></span>${ON.view !== 'account' ? ccBtn('on-account', 'Account', {}, 'sm') : ccBtn('on-roster', 'Characters', {}, 'sm')}${ON.view !== 'gm' && !guestNow() && (ON.session.gm || ON.view === 'account') ? ccBtn('on-gm', ON.session.gm ? 'GM tools' : 'Game Master', {}, 'sm') : ''}${guestNow() ? '' : ccBtn('on-logout', 'Sign out', {}, 'sm')}` : ''}</header>${auth ? `<div class="onbrand">${ccBrandHtml()}</div>` : ''}
    <main class="onpage" id="onpage"><h2>${title}</h2>${onBanner()}${body}</main></div>`;
}
function onHtml() {
  const v = ON.view, busy = ON.busy ? ' disabled' : '';
  if (v === 'loading') return onFrame('Connecting…', '<p class="ccnote">Reaching the Anniabreen Online server.</p>');
  if (v === 'unavailable' && (ON.unsure || ON_ONLY || onHosted())) return onFrame('No answer from the server', onStuckHtml());   // the realm's own page: try again, never a game alone
  if (v === 'unavailable') return onFrame('Online play is not available here', `<p>${ON.err ? onEsc(ON.err) : 'This copy of the game is not connected to an Anniabreen Online server (for example the GitHub Pages build). Online play needs the server.'}</p>
    <p class="ccnote">Offline play works exactly as before and your saved character is untouched.</p><div class="ccmenu">${ccBtn('on-home', 'Back to the title', {}, 'pri big')}</div>`);
  if (v === 'signin') return onFrame('Sign in', `${guestSigninNote()}<form class="onform" data-f="signin" novalidate>${onField('on-email', 'Email', 'email', 'autocomplete="username" inputmode="email" required maxlength="254"')}
    ${onField('on-pw', 'Password', 'password', 'autocomplete="current-password" required maxlength="72"')}${ON.betaAsk ? onBetaHtml() : ''}${onCaptchaHtml('login')}<div class="ccmenu"><button class="ccb pri big" type="submit"${busy}>Sign in</button></div></form>
    ${onProvidersHtml()}<div class="onlinks">${ccBtn('on-view', 'Create an account', { v: 'register' }, 'sm')}${ccBtn('on-view', 'Forgot your password?', { v: 'forgot' }, 'sm')}</div>
    ${ON_ONLY ? '' : '<p class="ccnote">Your offline character stays in this browser and is never uploaded. Online characters are made new, on the server.</p>'}`);
  if (v === 'register' && guestNow() && !onBetaFull()) return guestKeepHtml();
  if (v === 'register' && onBetaFull()) return onFrame('The beta is full', `<p>No new accounts can be made right now. If you already have one, sign in as usual.</p><div class="onlinks">${ccBtn('on-view', 'Sign in', { v: 'signin' }, 'sm')}</div>`);
  if (v === 'register') return onFrame('Create an account', `<form class="onform" data-f="register" novalidate>${onField('on-email', 'Email', 'email', 'autocomplete="email" inputmode="email" required maxlength="254"')}${onNewPwField('on-pw', 'Password')}
    ${onBetaHtml()}${onCaptchaHtml('register')}<div class="ccmenu"><button class="ccb pri big" type="submit"${busy}>Create account</button></div>
    <p class="ccnote">What we keep about you: <a href="https://anniabreen.com/privacy.html" target="_blank" rel="noopener noreferrer">privacy notice</a>.</p></form>
    ${onProvidersHtml()}<div class="onlinks">${ccBtn('on-view', 'I already have an account', { v: 'signin' }, 'sm')}</div>`);
  if (v === 'sent') return onFrame('Check your email', onSentHtml());
  if (v === 'forgot') return onFrame('Reset your password', `<form class="onform" data-f="forgot" novalidate>${onField('on-email', 'Email', 'email', 'autocomplete="email" inputmode="email" required maxlength="254"')}${onCaptchaHtml('recover')}<div class="ccmenu"><button class="ccb pri big" type="submit"${busy}>Send a reset link</button></div></form><div class="onlinks">${ccBtn('on-view', 'Back to sign in', { v: 'signin' }, 'sm')}</div>`);
  if (v === 'reset') return onFrame('Choose a new password', `<form class="onform" data-f="reset" novalidate>${onNewPwField('on-pw', 'New password')}<div class="ccmenu"><button class="ccb pri big" type="submit"${busy}>Save the new password</button></div></form>`);
  if (v === 'roster') return onFrame('Your characters', onRosterHtml(), true);
  if (v === 'account') return onFrame('Account', onAccountHtml(), true);
  if (v === 'lobby') return onFrame('Entering the world', '<div id="onlobby"></div>', true);
  if (v === 'gm') return onFrame('Game Master', onGmHtml(), true);
  return '';
}
/* after Create account (2026-12-24, a tester waited for an e-mail sent to a mistyped address): where it went, how to mend that, and
   the same e-mail once more. Says the same for every address, so it never tells which ones have an account. What was typed stays in
   memory only (ON.reg), until another screen is opened or somebody signs in. A second "Create account" is how the e-mail is sent
   again (server/src/auth/signup.ts); Supabase sends one address one e-mail a minute. */
const ON_RESEND_MS = 60000;
const onResendLeft = () => Math.max(0, Math.ceil(((ON.resendAt || 0) - Date.now()) / 1000));
const onResendLabel = () => onResendLeft() ? `Send it again in ${onResendLeft()} s` : 'Send it again';
function onResendWait() {
  ON.resendAt = Date.now() + ON_RESEND_MS; clearInterval(ON.resendT);
  ON.resendT = setInterval(() => {
    const b = document.querySelector('#ccin [data-c=on-resend]'); if (b) { b.textContent = onResendLabel(); b.disabled = !!onResendLeft() || ON.busy; }
    if (!onResendLeft()) clearInterval(ON.resendT);
  }, 500);
}
function onSentHtml() {
  const R = ON.reg;
  return `<p>We sent a link to</p><p class="onsentto">${R ? onEsc(R.body.email) : 'your address'}</p><p>Open it <b>in this browser</b> to finish; it signs you in.</p>
    <p class="ccnote">No email? Check your spam folder. It comes from <b>support@anniabreen.com</b>.</p>
    ${R ? `${onCaptchaHtml('register')}<div class="ccmenu">${ccBtn('on-resend', onResendLabel(), {}, 'pri big', onResendLeft() || ON.busy ? ' disabled' : '')}${ccBtn('on-fixmail', 'Wrong address? Change it', {})}</div>` : ''}
    <p class="ccnote"><b>Signed up before?</b> Then sign in instead. The email we send to an address that already has an account is a link to choose a new password.</p><div class="onlinks">${guestNow() ? ccBtn('on-roster', 'Back to my character', {}, 'sm') : ccBtn('on-view', 'Back to sign in', { v: 'signin' }, 'sm')}</div>`;
}
/* back to the form with everything but nothing to retype */
function onFixMail() {
  const R = ON.reg; if (!R) return;
  ON.view = 'register'; ON.err = ''; ON.msg = ''; ON.betaVal = R.beta; ccRender();
  for (const [id, v] of [['on-email', R.body.email], ['on-pw', R.body.password]]) { const el = document.getElementById(id); if (el) el.value = v; }
  const el = document.getElementById('on-email'); if (el && onFocusFor()) el.focus(); else if (el) el.scrollIntoView({ block: 'center' });
}
async function onResend() {
  const R = ON.reg; if (!R || onResendLeft()) return;
  const body = onCaptchaBody(Object.assign(sfFrom(), R.body));
  if (R.beta) await onBetaPass(R.beta.code);   // the pass lasts an hour
  try { await onApi('POST', '/api/auth/register', body); }
  catch (e) { if (e.status === 429) onResendWait(); throw e; }
  onResendWait(); ON.msg = 'Asked again. Only the newest email works.';
}
/* slips in the part after the @ that are worth a question; the player may still keep the address as typed */
const ON_DOMAIN_SLIPS = { 'gmail.com': 'gmial gmai gmal gamil gnail gmaill gmail.co gmail.cm gmail.om', 'hotmail.com': 'hotmial hotmai hotmal hotmil hotmail.co', 'outlook.com': 'outlok outloo outllok outlook.co', 'yahoo.com': 'yaho yahooo yahoo.co', 'icloud.com': 'iclod icoud icloud.co' };
function onMailFix(email) {
  const at = email.lastIndexOf('@'); if (at < 1) return null;
  const dom = email.slice(at + 1).toLowerCase(), name = email.slice(0, at + 1);
  for (const [good, slips] of Object.entries(ON_DOMAIN_SLIPS)) if (slips.split(' ').some(w => dom === (w.includes('.') ? w : w + '.com'))) return name + good;
  return /\.(con|cmo|ocm|comm)$/.test(dom) ? name + dom.replace(/\.\w+$/, '.com') : null;
}
function onRosterHtml() {
  const R = ON.roster; if (!R) return ON.busy ? '<p class="ccnote">Loading your characters…</p>' : `<p>You are signed in, but your characters did not load.</p><div class="ccmenu">${ccBtn('on-roster', 'Try again', {}, 'pri big')}</div>`;
  const realmSel = `<div class="onrealm"><label class="cclab" for="on-realm">Realm</label><select id="on-realm" data-c="on-realm">${ON.realms.map(r => `<option value="${onEsc(r.id)}"${r.id === ON.realm ? ' selected' : ''}>${onEsc(r.name)}${r.status !== 'open' ? ' (' + onEsc(r.status) + ')' : ''} — ${r.slots.used}/${r.slots.max}</option>`).join('')}</select></div>`;
  const cards = R.characters.map(c => {
    const del = ON.confirmDel === c.id;
    return `<article class="oncard"><div class="onstage"><canvas class="onport" width="80" height="104" data-look="${onEsc(JSON.stringify(c.appearance))}" role="img" aria-label="${onEsc(c.name)} as seen in the world"></canvas></div>
      <div class="oninfo"><b>${onEsc(c.name)}</b><span class="ccnote">${onEsc(c.title)} · ${onEsc(c.startingTownName)}</span><span class="cctk">STR ${c.stats.str} · DEX ${c.stats.dex} · INT ${c.stats.int}</span>
      ${del ? `<form class="ondel" data-f="delete" data-id="${c.id}"><label class="cclab" for="on-delname">Type <b>${onEsc(c.name)}</b> to delete. It can be restored for ${ON_PURGE} days.</label><input id="on-delname" autocomplete="off" ${ON_KB_NAME} maxlength="40"><div class="ccrow"><button class="ccb sm" type="submit">Delete</button>${ccBtn('on-delno', 'Keep', {}, 'sm')}</div></form>`
        : `<div class="ccrow">${ccBtn('on-play', 'Play', { id: c.id }, 'pri')}${ccBtn('on-del', 'Delete…', { id: c.id }, 'sm')}</div>`}</div></article>`; }).join('');
  const free = R.slots.max - R.slots.used;
  const empty = free > 0 ? `<button type="button" class="oncard onnew" data-c="on-new"${R.realm.status !== 'open' ? ' disabled' : ''}><b>+ New character</b><span class="ccnote">${free} of ${R.slots.max} slots free</span></button>` : `<p class="ccnote">${R.slots.max === 1 ? 'Your one character slot is' : `All ${R.slots.max} slots are`} in use.</p>`;
  const gone = R.deleted.length ? `<details class="ccguide"><summary>Recently deleted (${R.deleted.length})</summary>${R.deleted.map(c => `<div class="ccgi"><b>${onEsc(c.name)}</b> <span class="ccnote">restorable until ${onEsc(new Date(c.purgeAfter).toLocaleDateString())}</span> ${ccBtn('on-restore', 'Restore', { id: c.id }, 'sm')}</div>`).join('')}</details>` : '';
  /* what the beta leaves you (docs/server/BETA_KEEPSAKE.md): a promise on the beta realm, the names still kept for you on the launch realm */
  const B = R.beta || {}, title = SF.CREATION.HONOURS.beta, keep = B.keeper ? (B.names.length ? `You played the beta. ${B.names.length > 1 ? 'These names are' : 'This name is'} kept for you: <b>${B.names.map(onEsc).join(', ')}</b>. ` : 'You played the beta. ') + `Each of your characters gets the title ${title} and a beta cape when it enters the world.`
    : B.listed && onBetaOn() ? `You are on the beta list. At launch the names of the characters you have played are kept for you, with a beta cape and the title ${title}. Use the same email then.` : '';
  return `${ON.left ? `<div class="onleft"><p>${onLeftText()}</p>${sfDiscordHtml()}</div>` : ''}${keep ? `<p class="ccnote onkeep">${keep}</p>` : ''}${guestBannerHtml()}${realmSel}<div class="oncards">${cards}${empty}</div>${gone}`;
}
const ON_PURGE = 7;
/* leaving the world: what is half done, and what could come next. Kept in this tab only, for the screen after the page has loaded again */
function owLeftNote() {
  const held = Object.keys(gqAll()).filter(id => GQD[id] && gq(id).s === 'active').sort((a, b) => (b === P.cx.track) - (a === P.cx.track) || (gq(b).at || 0) - (gq(a).at || 0));
  const done = Object.keys(gqAll()).filter(id => GQD[id] && gq(id).s === 'done').pop(), next = held.length ? null : done && gqNextLead(done), n = next && jrGiver(GQD[next]);
  return { name: P.name, held: held.slice(0, 3).map(id => GQD[id].n + (gqReady(id) ? ' (ready to hand in)' : '')), more: Math.max(0, held.length - 3), next: n ? `${GQD[next].n}, from ${n.name.split(',')[0]}` : '' };
}
function onLeftText() {
  let o = null; try { o = JSON.parse(sessionStorage.getItem('shardfall.left')); } catch (e) { }
  const list = o && Array.isArray(o.held) ? o.held.map(onEsc).join(', ') : '', half = list ? `${onEsc(o.name)} still has in hand: <b>${list}</b>${o.more ? ` and ${+o.more} more` : ''}. ` : o && o.next ? `Next for ${onEsc(o.name)}: <b>${onEsc(o.next)}</b>. ` : '';
  return `Safe travels. ${half}Tell us how it went, or find people to play with.`;
}
/* ---- Game Master (v0.44): the server checks the GM password against its own secret hash; see server/src/gm/ ---- */
async function onLoadGm() {
  ON.view = 'gm'; ON.busy = true; ON.gm = ON.gm || { players: null, off: false }; ccRender();
  try { const st = await onApi('GET', '/api/gm/status'); ON.session.gm = st.gm; ON.gm.until = st.until; ON.gm.off = false; ON.gm.mfa = st.mfa || null; ON.gm.role = st.role || null;
    if (st.gm && (st.can || []).includes('sanction')) { try { ON.gm.sanctions = (await onApi('GET', '/api/gm/sanctions?active=1')).sanctions; } catch (e) { ON.gm.sanctions = null; } }   // PL-11-01
    if (st.gm) { try { ON.gm.steps = await onApi('GET', '/api/gm/steps'); } catch (e) { ON.gm.steps = null; } }   // where newcomers stop
    if (st.gm) { try { ON.gm.susp = await onApi('GET', '/api/gm/suspicions' + (ON.gm.suspAll ? '?all=1' : '')); } catch (e) { ON.gm.susp = null; } }   // PL-03-06
    ON.gm.players = st.gm ? (await onApi('GET', '/api/gm/players')).players : null; ON.gm.can = st.can || [];
    if (st.gm) { const q = await onApi('GET', '/api/gm/pages'); ON.gm.pages = q.pages; ON.gm.counts = q.counts; try { ON.gm.guides = (await onApi('GET', '/api/gm/guides')).guides; } catch (e) { ON.gm.guides = null; }   /* UOR-9c */ try { ON.gm.hw = await onApi('GET', '/api/gm/hearthwake'); } catch (e) { ON.gm.hw = null; } try { ON.gm.events = (await onApi('GET', '/api/gm/events')).events; } catch (e) { ON.gm.events = null; } } }   // SBX-8: live events   // MP-08d: the help queue; Hearthwake: the realm's winter-event mode
  catch (e) { if (e.status === 404) ON.gm.off = true; else if (e.status === 403) { ON.session.gm = false; ON.gm.players = null; } else ON.err = e.message; }
  ON.busy = false; ccRender('#on-gmpw');
}
/* Supabase Auth answers the QR code as bare SVG text, which is not an address an <img> can load */
const onQrSrc = q => /^data:/.test(q) ? q : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q);
function onGmHtml() {
  const G = ON.gm || {}; if (ON.busy && !G.players) return '<p class="ccnote">Loading…</p>';
  if (G.off) return '<p>Game Master is not set up on this server.</p><p class="ccnote">The server owner turns it on with the GM_PASSWORD_HASH secret (docs/server/GAME_MASTER.md).</p>';
  if (!ON.session.gm || G.reauth) { const mf = G.mfa || {}, en = G.enrol;   // PL-11-02: GM tools need the code from an authenticator app (always on the public realm)
    return `<p class="ccnote">${G.reauth ? 'This needs a fresh Game Master sign-in.' : 'Signed in as your account.'} Enter the Game Master password${mf.required ? ' and the 6-digit code from your authenticator app' : ''} to unlock GM tools for this session.</p>
    <form class="onform" data-f="gmlogin" novalidate>${onField('on-gmpw', 'Game Master password', 'password', 'autocomplete="current-password" required maxlength="256"')}${mf.required ? onField('on-gmcode', 'Authenticator code', 'text', 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"') : ''}<div class="ccmenu"><button class="ccb pri big" type="submit"${ON.busy ? ' disabled' : ''}>Unlock GM tools</button></div></form>
    ${mf.required ? (en ? `<div class="ccsec"><div class="cchd"><span>Set up your authenticator</span></div><p class="ccnote">Add this key to an authenticator app (scan the code or type the key), then enter the 6-digit code it shows.</p>${en.qr ? `<img alt="Authenticator QR code" src="${onEsc(onQrSrc(en.qr))}" width="180" height="180">` : ''}<p><code>${onEsc(en.secret || '')}</code></p>${/^otpauth:/.test(en.uri || '') ? `<p><a class="ccb sm" href="${onEsc(en.uri)}">Open in the authenticator app on this device</a></p>` : ''}
      <form class="onform" data-f="gmmfa">${onField('on-gmmfa', 'Code from the app', 'text', 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"')}<button class="ccb sm" type="submit">Confirm</button></form></div>`
      : `<p class="ccnote">No authenticator yet? ${ccBtn('on-gmenrol', 'Set up authenticator', {}, 'sm')} (you may be asked to sign in again first)</p>`) : ''}`; }
  const ps = (G.players || []).slice().sort((a, b) => a.name.localeCompare(b.name));
  return `<p class="onmsg">Game Master tools are unlocked${G.role ? ' (' + onEsc(G.role) + ')' : ''}${G.until ? ' until ' + onEsc(new Date(G.until).toLocaleTimeString()) : ''}. ${ccBtn('on-gmout', 'Lock GM tools', {}, 'sm')}</p>
    ${G.hw ? `<div class="ccsec"><div class="cchd"><span>Hearthwake (winter event)</span></div><p class="ccnote">Now ${G.hw.on ? 'running' : 'not running'} (${G.hw.mode === 'auto' ? 'by the calendar, ' + SF_HEARTHWAKE.WINDOW.from[1] + ' December to ' + SF_HEARTHWAKE.WINDOW.to[1] + ' January' : 'forced ' + G.hw.mode}). Everyone online sees the change at once; a restart goes back to the server's setting.</p><div class="ccmenu">${SF_HEARTHWAKE.MODES.map(m => ccBtn('on-gmhw', m === 'auto' ? 'By the calendar' : m === 'on' ? 'Force on' : 'Force off', { m }, 'sm' + (G.hw.mode === m ? ' pri' : ''))).join(' ')}</div></div>` : ''}
    <div class="ccsec"><div class="cchd"><span>Message everyone online</span></div><form class="onform" data-f="gmsay">${onField('on-gmsay', 'Notice', 'text', 'maxlength="240" autocomplete="off"')}<button class="ccb sm" type="submit">Send</button></form></div>
    <div class="ccsec"><div class="cchd"><span>Online now (${ps.length})</span> ${ccBtn('on-gm', 'Refresh', {}, 'sm')}</div>${ps.length ? ps.map(p => `<div class="ccgi"><b>${onEsc(p.name)}</b> <span class="ccnote">${onEsc(p.title || '')}${p.connected ? '' : ' · reconnecting'}</span> ${ccBtn('on-gmkick', 'Remove from realm', { id: p.characterId }, 'sm')}${(G.can || []).includes('help') && G.guides ? ccBtn('on-gmguide', 'Make guide', { id: p.characterId, on: '1' }, 'sm') : ''}</div>`).join('') : '<p class="ccnote">Nobody is online.</p>'}</div>
    ${onGmGiveHtml(G)}
    ${onGmPagesHtml(G)}
    ${onGmGuidesHtml(G)}
    ${onGmEventsHtml(G)}
    ${onGmStepsHtml(G)}${onGmSuspicionsHtml(G)}
    ${onGmSanctionsHtml(G)}
    <p class="ccnote">Skills and stats stay in the offline GM menu; online, items go through compensations (grant, revoke) and event chests, which the economy journal records.</p>`;
}
/* giving back a lost item (MP-09-02 compensation, admin only): the character by name, the thing by the name the game shows */
function onGmGiveHtml(G) {
  if (!(G.can || []).includes('compensate')) return G.role === 'moderator' ? '<p class="ccnote">Giving items and banning need the admin role (GM_ROLES on the server).</p>' : '';
  return `<div class="ccsec"><div class="cchd"><span>Give back a lost item</span></div>
    <form class="onform" data-f="gmgive">${onField('on-gvname', 'Character name (exact)', 'text', 'maxlength="40" autocomplete="off" ' + ON_KB_NAME)}${onField('on-gvitem', 'Item (its name in the game, e.g. Kryss, Gold)', 'text', 'maxlength="64" autocomplete="off" list="on-gmitems"')}${onField('on-gvqty', 'How many', 'number', 'min="1" max="1000000" value="1"')}<div class="ccfield"><label class="cclab" for="on-gvbox">Put it in</label><select id="on-gvbox"><option value="pack">backpack</option><option value="bank">bank</option></select></div>${onField('on-gvwhy', 'Reason (kept in the record)', 'text', 'maxlength="500" autocomplete="off"')}<button class="ccb sm" type="submit">Give</button></form>
    <datalist id="on-gmitems">${Object.values(SF.ITEMS).map(i => `<option value="${onEsc(i.n)}"></option>`).join('')}</datalist></div>`;
}
/* what a Game Master typed for a thing: its id or its name in the game */
function onGmItemId(t) { const s = String(t || '').trim().toLowerCase(); if (!s) throw { message: 'Name the item.' };
  if (Object.prototype.hasOwnProperty.call(SF.ITEMS, s)) return s;
  const hit = Object.keys(SF.ITEMS).find(k => String(SF.ITEMS[k].n).toLowerCase() === s); if (!hit) throw { message: 'No item is called “' + t.trim() + '”. Pick a name from the list.' }; return hit; }
/* PL-11-01 (server/src/gm/sanctions.ts): mute and suspend (moderators) or ban (admins) a player's whole account, always with a
   reason the player is shown; the list shows the sanctions in force, each with Lift. */
function onGmSanctionsHtml(G) {
  const can = G.can || []; if (!can.includes('sanction')) return '';
  const xs = G.sanctions || [], kinds = can.includes('ban') ? ['mute', 'suspend', 'ban'] : ['mute', 'suspend'];
  const one = x => `<div class="ccgi"><b>${onEsc(x.kind)}</b> ${onEsc(x.characters || x.accountId)} <span class="ccnote">${x.until ? 'until ' + onEsc(new Date(x.until).toLocaleString()) : 'permanent'} · ${onEsc(x.reason)}</span> ${x.kind !== 'ban' || can.includes('ban') ? `<form class="onform" data-f="gmlift" data-id="${x.id}">${onField('on-sxlift-' + x.id, 'Why it is lifted (kept in the record)', 'text', 'maxlength="500" autocomplete="off"')}<button class="ccb sm" type="submit">Lift</button></form>` : ''}</div>`;
  return `<div class="ccsec"><div class="cchd"><span>Mutes, suspensions and bans (${xs.length} in force)</span></div>
    <form class="onform" data-f="gmsanction" id="on-sxform">${onField('on-sxname', 'Character name (exact)', 'text', 'maxlength="40" autocomplete="off" ' + ON_KB_NAME + (G.sxname ? ` value="${onEsc(G.sxname)}"` : ''))}<div class="ccfield"><label class="cclab" for="on-sxkind">What</label><select id="on-sxkind">${kinds.map(k => `<option value="${k}">${k}</option>`).join('')}</select></div>${onField('on-sxhours', 'Hours (mute, suspend)', 'number', 'min="0.1" max="8760" step="0.1" value="24"')}${onField('on-sxwhy', 'Reason (the player is shown it)', 'text', 'maxlength="500" autocomplete="off"')}<button class="ccb sm" type="submit">Apply to the account</button></form>
    ${xs.length ? xs.map(one).join('') : '<p class="ccnote">None in force.</p>'}</div>`;
}
/* PL-03-06 (server/src/gm/watch.ts, gm/suspicions.ts): the suspicious-activity log. The server flags gold, item and skill gains,
   trades, movement and actions sent too fast, failed sign-ins and many accounts from one address; it never acts by itself. A
   moderator reads the flag, marks it reviewed with a note, and may fill the character into the mute/suspend form below. */
/* how far newcomers got, day by day, and what broke in their browsers (server/src/ops/steps.ts, docs/server/NEWCOMER_STEPS.md) */
const ON_STEPS = [['open', 'Opened'], ['loaded', 'Loaded'], ['play', 'Play'], ['guest', 'Guest'], ['form', 'Form'], ['signup', 'Sent'], ['account', 'Confirmed'], ['character', 'Character'], ['world', 'World'], ['rats', 'Rats'], ['bigrat', 'Big rat'], ['court', 'King'], ['errand', 'Errand'], ['fell', 'Deaths'], ['min1', '1 min'], ['min5', '5 min'], ['min10', '10 min'], ['min30', '30 min'], ['again', 'Came back'], ['day1', 'Next day']];
const ON_ENDS = [['left', 'Pressed Leave'], ['closed', 'Closed the page'], ['lost', 'Line lost'], ['error', 'After an error'], ['restart', 'Server restart'], ['other', 'Other']], ON_MARKS = [['min0', 'Under 1 min'], ['min1', '1 min'], ['min5', '5 min'], ['min10', '10 min'], ['min30', '30 min']],
  ON_STAGES = [['start', 'Before the first rat'], ['rats', 'Among the rats'], ['king', 'On the way to the king'], ['court', 'After the king'], ['errands', 'After an errand'], ['ghost', 'As a ghost']];   // ENDS, MARKS and STAGES in steps.ts
const ON_AD_STEPS = ON_STEPS.filter(s => ['open', 'play', 'guest', 'world', 'min1', 'min5'].includes(s[0]));   // AD_STEPS in steps.ts
/* the new players of the last 30 days and where they came from (server/src/ops/arrival.ts): new accounts only, and only what is known */
function onGmPeopleHtml(R) {
  const L = R.people || []; if (!L.length) return '';
  const min = m => m >= 300 ? '5 h or more' : m >= 60 ? Math.floor(m / 60) + ' h ' + m % 60 + ' min' : m + ' min', when = t => t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="ccsec"><div class="cchd"><span>New players</span></div><div style="overflow-x:auto"><table class="onsteps onnewp"><thead><tr>${['Name', 'Came from', 'Country', 'On', 'Account', 'Played', 'First came', 'Last came'].map(s => `<th scope="col">${s}</th>`).join('')}</tr></thead>
    <tbody>${L.map(p => `<tr><th scope="row">${onEsc(p.names.join(', '))}</th>${[p.from || 'not recorded', p.country || '', p.device || '', p.guest ? 'guest' : 'email', min(+p.minutes || 0), when(p.since), when(p.played)].map(s => `<td>${onEsc(s)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}
/* the days' totals by site, country and device: opened the page / new in the world / five minutes */
function onGmFromHtml(R) {
  const sum = k => { const o = {}; for (const d of R.days) for (const [x, n] of Object.entries((d.from || {})[k] || {})) { const e = o[x] = o[x] || { open: 0, play: 0, world: 0, min5: 0 }; for (const s in e) e[s] += +n[s] || 0; } return Object.entries(o).sort((a, b) => b[1].open - a[1].open || b[1].world - a[1].world); };
  const T = [['from', 'Came from'], ['land', 'Country'], ['on', 'On']].map(([k, t]) => [t, sum(k)]).filter(x => x[1].length); if (!T.length) return '';
  return `<p class="ccnote">Where they came from, these ${R.days.length} days together:</p>${T.map(([t, l]) => `<div style="overflow-x:auto"><table class="onsteps onfrom"><thead><tr><th scope="col">${t}</th><th scope="col">Opened</th><th scope="col">Play</th><th scope="col">World</th><th scope="col">5 min</th></tr></thead>
    <tbody>${l.slice(0, 20).map(([x, n]) => `<tr><th scope="row">${onEsc((R.names || {})[x] || x)}</th><td>${n.open}</td><td>${n.play}</td><td>${n.world}</td><td>${n.min5}</td></tr>`).join('')}</tbody></table></div>`).join('')}`;
}
/* how new players' stays ended, and where they stood: these days together */
function onGmEndsHtml(R) {
  const sum = f => R.days.reduce((n, d) => n + (+f(d) || 0), 0), rows = ON_ENDS.map(([k, t]) => [t, ON_MARKS.map(m => sum(d => ((d.ends || {})[k] || {})[m[0]])), sum(d => (d.resumed || {})[k])]).filter(r => r[2] || r[1].some(Boolean)); if (!rows.length) return '';
  const st = ON_STAGES.map(([k, t]) => [t, sum(d => (d.stops || {})[k])]).filter(r => r[1]);
  return `<p class="ccnote">How new players' stays ended, these ${R.days.length} days together, by the time they had played in all. "Back in time" is a reload or a lost line that returned: no ending.</p><div style="overflow-x:auto"><table class="onsteps onends"><thead><tr><th scope="col">Ended</th>${ON_MARKS.map(m => `<th scope="col">${m[1]}</th>`).join('')}<th scope="col">Back in time</th></tr></thead>
    <tbody>${rows.map(r => `<tr><th scope="row">${r[0]}</th>${r[1].map(n => `<td>${n}</td>`).join('')}<td>${r[2]}</td></tr>`).join('')}</tbody></table></div>${st.length ? `<p class="ccnote">Where they stood: ${st.map(r => `${r[0].toLowerCase()} <b>${r[1]}</b>`).join(', ')}.</p>` : ''}`;
}
function onGmStepsHtml(G) {
  const R = G.steps; if (!R) return ''; const ads = R.days.flatMap(d => Object.entries(d.ads || {}).sort().map(([ad, n]) => ({ day: d.day, ad, n })));
  return onGmPeopleHtml(R) + `<div class="ccsec"><div class="cchd"><span>Newcomers, step by step</span></div><div style="overflow-x:auto"><table class="onsteps"><thead><tr><th scope="col">Day</th>${ON_STEPS.map(s => `<th scope="col">${s[1]}</th>`).join('')}<th scope="col">Errors</th></tr></thead>
    <tbody>${R.days.map(d => `<tr><th scope="row">${onEsc(d.day.slice(5))}</th>${ON_STEPS.map(s => `<td>${+d.steps[s[0]] || 0}</td>`).join('')}<td>${+d.errors.n || 0}</td></tr>`).join('')}</tbody></table></div>
    ${ads.length ? `<p class="ccnote">Of these, brought by our ads:</p><div style="overflow-x:auto"><table class="onsteps onads"><thead><tr><th scope="col">Day</th><th scope="col">Ad</th>${ON_AD_STEPS.map(s => `<th scope="col">${s[1]}</th>`).join('')}</tr></thead>
    <tbody>${ads.map(x => `<tr><th scope="row">${onEsc(x.day.slice(5))}</th><td>${onEsc(x.ad)}</td>${ON_AD_STEPS.map(s => `<td>${+x.n[s[0]] || 0}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
    ${onGmEndsHtml(R)}
    ${onGmFromHtml(R)}
    ${R.errors.length ? `<details class="ccguide"><summary>Errors in players' browsers (${R.errors.length} kinds)</summary>${R.errors.map(e => `<div class="ccgi"><b>${+e.n} × ${onEsc(e.message)}</b><br><span class="ccnote">${onEsc(e.day)} · ${onEsc(e.build)} · ${onEsc(e.browser)} · ${onEsc(e.place)}</span><pre class="onstack">${onEsc(e.stack)}</pre></div>`).join('')}</details>` : ''}</div>`;
}
function onGmSuspicionsHtml(G) {
  const S = G.susp; if (!S) return '';
  const can = G.can || [], open = Object.values(S.open || {}).reduce((a, b) => a + b, 0), fs = S.flags || [];
  const who = x => x.characterName || (x.characters ? 'account of ' + x.characters : x.signal === 'signin_failed' ? 'one address (hashed)' : x.accountId || '—');
  const det = x => { const d = x.detail || {}; return d.accounts ? d.accounts.length + ' accounts' : d.op ? 'last: ' + d.op : d.last ? 'last: ' + d.last : d.mfa ? 'code' : ''; };
  const per = m => m >= 1440 ? (m / 1440) + ' d' : m >= 60 ? (m / 60) + ' h' : m + ' min';
  const one = x => `<div class="ccgi"><b${x.severity === 'high' ? ' style="color:#ff9a7a"' : ''}>${onEsc(x.label)}</b> ${onEsc(who(x))}${x.sanctions ? ` <span class="ccnote">(${onEsc(x.sanctions)} in force)</span>` : ''}
    <span class="ccnote">${onEsc(String(x.value))} in ${per(x.minutes)} (limit ${onEsc(String(x.limit))}) · ${onEsc(new Date(x.at).toLocaleString())}${det(x) ? ' · ' + onEsc(det(x)) : ''}</span>
    ${x.reviewedAt ? `<span class="ccnote">Reviewed: ${onEsc(x.reviewNote || '')}</span>` : can.includes('sanction') ? `<form class="onform" data-f="gmsusp" data-id="${x.id}">${onField('on-susp-' + x.id, 'What you found (kept in the record)', 'text', 'maxlength="1000" autocomplete="off"')}<button class="ccb sm" type="submit">Mark reviewed</button>${x.characterName || x.characters ? ' ' + ccBtn('on-sxfill', 'Mute or suspend…', { n: x.characterName || x.characters.split(', ')[0] }, 'sm') : ''}</form>` : ''}</div>`;
  return `<div class="ccsec"><div class="cchd"><span>Suspicious activity (${open} to review)</span></div>
    <p class="ccnote">Flags the server raised; nothing was done to the player. Look before you act.${S.watch && !S.watch.secretThresholds ? ' This server runs on the development limits (SUSPICION_THRESHOLDS is not set).' : ''} ${ccBtn('on-suspall', G.suspAll ? 'Only to review' : 'Show reviewed too', {}, 'sm')}</p>
    ${fs.length ? fs.map(one).join('') : '<p class="ccnote">Nothing to review.</p>'}</div>`;
}
/* SBX-8 (server/src/gm/events.ts, gm/eventroutes.ts): live events. A moderator starts an event and, inside it, raises named groups of
   existing creatures (they drop nothing), heralds who cry a line and props from the town kit; stopping the event takes them all
   away. An admin (fresh GM sign-in) may also set out an event chest or raise a group with its loot; both are written to the economy
   journal with the reason. "At" is x, y in tiles; left blank it is where your own character stands in the world. */
const ON_GM_DECOR = ['td_banner_blue', 'td_banner_red', 'td_brazier', 'td_torch_post', 'td_lantern', 'td_lantern_double', 'td_candelabra', 'td_bench_wood', 'td_bench_stone', 'td_barrels', 'td_crates', 'td_sacks', 'td_hay_bales', 'td_cask_rack', 'td_firewood', 'td_stall_bread', 'td_stall_cloth', 'td_stall_produce', 'td_stall_pottery', 'td_flower_cart', 'td_flowerpots', 'td_instruments', 'td_notice_board', 'td_signpost', 'td_statue_knight', 'td_tree_small', 'td_handcart', 'td_weapon_rack', 'td_stocks'];
function onGmEventsHtml(G) {
  const can = G.can || [], ev = can.includes('event'), admin = can.includes('compensate'), evs = G.events || [];
  if (!G.events && !ev) return '';
  const at = id => onField(id, 'At (x, y; blank: where you stand)', 'text', 'maxlength="24" autocomplete="off" placeholder="where you stand"');
  const one = e => `<div class="ccgi"><b>${onEsc(e.name)}</b> <span class="ccnote">${onEsc(e.realm)} · since ${onEsc(new Date(e.at).toLocaleTimeString())} · ${e.groups.reduce((n, g) => n + g.alive, 0)} creatures, heralds ${e.heralds.length}, props ${e.decor.length}, chests ${e.chests.length}</span> ${ev ? ccBtn('on-evstop', 'Stop the event', { ev: e.id }, 'sm') : ''}
    ${e.groups.map(g => `<div class="ccnote">${onEsc(g.id)}: ${g.alive}/${g.spawned} ${onEsc(g.name || g.type)}${g.loot ? ' (with loot)' : ''} at ${Math.round(g.x)}, ${Math.round(g.y)} ${ev && g.alive ? ccBtn('on-evdespawn', 'Despawn', { ev: e.id, g: g.id }, 'sm') : ''}</div>`).join('')}
    ${e.heralds.map(h => `<div class="ccnote">${onEsc(h.id)}: ${onEsc(h.name)}: “${onEsc(h.line)}”${h.every ? ' every ' + h.every + ' s' : ''} ${ev ? ccBtn('on-evhgone', 'Remove', { ev: e.id, h: h.id }, 'sm') : ''}</div>`).join('')}
    ${e.decor.map(d => `<span class="ccnote">${onEsc(d.kind.replace(/^td_/, '').replace(/_/g, ' '))} ${ev ? ccBtn('on-evdgone', '×', { ev: e.id, d: d.id }, 'sm') : ''}</span>`).join(' ')}
    ${ev ? `<form class="onform" data-f="evspawn" data-ev="${e.id}">${onField('on-evtype-' + e.id, 'Creature (species id, e.g. orc, skeleton)', 'text', 'maxlength="64" autocomplete="off"')}${onField('on-evn-' + e.id, 'How many (1-20)', 'number', 'min="1" max="20" value="1"')}${onField('on-evname-' + e.id, 'Name shown (optional)', 'text', 'maxlength="48" autocomplete="off"')}${onField('on-evhue-' + e.id, 'Rare coat (optional, a tameable animal: ' + Object.keys(SF_RAREHUES.HUES).join(', ') + '); a player may tame it', 'text', 'maxlength="16" autocomplete="off"')}${at('on-evat-' + e.id)}${admin ? onField('on-evloot-' + e.id, 'With loot: the reason (admin; blank: no loot)', 'text', 'maxlength="500" autocomplete="off"') : ''}<button class="ccb sm" type="submit">Spawn group</button></form>
    <form class="onform" data-f="evherald" data-ev="${e.id}"><div class="ccfield"><label class="cclab" for="on-evh-${e.id}">Herald</label><select id="on-evh-${e.id}"><option value="">A new herald</option>${e.heralds.map(h => `<option value="${onEsc(h.id)}">${onEsc(h.id + ' ' + h.name)}</option>`).join('')}</select></div>${onField('on-evhname-' + e.id, 'New herald\'s name', 'text', 'maxlength="48" autocomplete="off"')}${onField('on-evline-' + e.id, 'Line', 'text', 'maxlength="160" autocomplete="off"')}${onField('on-evevery-' + e.id, 'Again every (s; 0 once)', 'number', 'min="0" max="900" value="0"')}${at('on-evhat-' + e.id)}<button class="ccb sm" type="submit">Cry</button></form>
    <form class="onform" data-f="evdecor" data-ev="${e.id}"><div class="ccfield"><label class="cclab" for="on-evkind-${e.id}">Prop</label><select id="on-evkind-${e.id}">${ON_GM_DECOR.map(k => `<option value="${k}">${k.replace(/^td_/, '').replace(/_/g, ' ')}</option>`).join('')}</select></div>${at('on-evdat-' + e.id)}<button class="ccb sm" type="submit">Set out</button></form>` : ''}
    ${admin ? `<form class="onform" data-f="evchest" data-ev="${e.id}">${onField('on-evitems-' + e.id, 'Chest items (e.g. gold 500, kryss 1)', 'text', 'maxlength="400" autocomplete="off"')}${onField('on-evcname-' + e.id, 'Chest name (optional)', 'text', 'maxlength="48" autocomplete="off"')}${onField('on-evwhy-' + e.id, 'Reason (in the journal)', 'text', 'maxlength="500" autocomplete="off"')}${at('on-evcat-' + e.id)}<button class="ccb sm" type="submit">Set out chest</button></form>` : ''}</div>`;
  return `<div class="ccsec"><div class="cchd"><span>Live events (${evs.length})</span> ${ccBtn('on-gm', 'Refresh', {}, 'sm')}</div>
    ${ev ? `<div class="ccmenu">${ccBtn('on-gmhide', 'Go unseen', { on: 1 }, 'sm')} ${ccBtn('on-gmhide', 'Show yourself', { on: 0 }, 'sm')}</div><form class="onform" data-f="evstart">${onField('on-evnew', 'New event name', 'text', 'maxlength="48" autocomplete="off"')}<button class="ccb sm" type="submit">Start event</button></form>` : ''}
    ${evs.length ? evs.map(one).join('') : '<p class="ccnote">No event is running.</p>'}</div>`;
}
/* "x, y" → { x, y }, blank → {} (the server uses your character's place); anything else is refused here */
function onGmAt(t) { t = String(t || '').trim(); if (!t) return {}; const m = /^(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)$/.exec(t); if (!m) throw { message: 'Write the place as x, y (or leave it blank).' }; return { x: +m[1], y: +m[2] }; }
/* "gold 500, iron sword 1" → [{ itemDef, qty }] */
function onGmItems(t) { const out = []; for (const part of String(t || '').split(',').map(x => x.trim()).filter(Boolean)) { const m = /^(.*?)(?:\s+(\d+))?$/.exec(part); out.push({ itemDef: onGmItemId(m[1]), qty: m[2] ? +m[2] : 1 }); } if (!out.length) throw { message: 'Name at least one item.' }; return out; }
/* MP-08d (server/src/gm/pages.ts): the help queue, oldest first. Claim a page, go to it (your own character in the world, on
   another tab or device, moves there), send a stuck player to the nearest town, close it with a note (only GMs see it) and an
   optional reply the player is shown. The lines the player saw go with each page; they are evidence, not to be passed on. */
function onGmPagesHtml(G) {
  const ps = G.pages || [], c = G.counts || { open: 0, claimed: 0 }, help = (G.can || []).includes('help'), cat = { stuck: 'Stuck', harass: 'Report', bug: 'Bug', other: 'Other' };
  const age = t => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? m + ' min' : Math.round(m / 60) + ' h'; };
  const one = p => `<div class="ccgi"><b>${onEsc(cat[p.category] || p.category)}</b> · ${onEsc(p.characterName)}${p.about ? ' about <b>' + onEsc(p.about.name) + '</b>' : ''} <span class="ccnote">${age(p.createdAt)} ago · ${p.status === 'claimed' ? 'claimed' : 'waiting'}${p.at ? ` · at ${Math.round(p.at.x)}, ${Math.round(p.at.y)}` : ''}</span>
    ${p.text ? `<p>${onEsc(p.text)}</p>` : ''}${p.heard.length ? `<details><summary class="ccnote">What they saw said (${p.heard.length})</summary>${p.heard.map(l => `<div class="ccnote">${onEsc(new Date(l.at).toLocaleTimeString())} <b>${onEsc(l.name)}</b>: ${onEsc(l.t)}</div>`).join('')}</details>` : ''}${p.near.length ? `<p class="ccnote">Near: ${p.near.map(n => onEsc(n.name) + ' (' + Number(n.d) + ' m)').join(', ')}</p>` : ''}
    ${help ? `<div class="ccmenu">${p.status === 'open' ? ccBtn('on-pgclaim', 'Claim', { id: p.id }, 'sm') : ''}${p.at ? ccBtn('on-pggoto', 'Go to', { id: p.id }, 'sm') : ''}${ccBtn('on-pgunstick', 'Send to town', { id: p.id }, 'sm')}</div>
    <form class="onform" data-f="pgclose" data-id="${p.id}">${onField('on-pgnote-' + p.id, 'Note (Game Masters only)', 'text', 'maxlength="1000" autocomplete="off"')}${onField('on-pgreply-' + p.id, 'Reply to the player (optional)', 'text', 'maxlength="240" autocomplete="off"')}<button class="ccb sm" type="submit">Close page</button></form>` : ''}</div>`;
  return `<div class="ccsec"><div class="cchd"><span>Help pages (${c.open} waiting, ${c.claimed} claimed)</span> ${ccBtn('on-gm', 'Refresh', {}, 'sm')}</div>${ps.length ? ps.map(one).join('') : '<p class="ccnote">No pages waiting.</p>'}</div>`;
}
/* UOR-9c (server/src/gm/guides.ts): Greenhand guides. Appoint from "Online now" (Make guide); a guide's account answers Greenhands'
   calls for a hand in the game's Help window. Never a Greenhand, never your own account. */
function onGmGuidesHtml(G) {
  if (!G.guides) return '';
  const help = (G.can || []).includes('help');
  return `<div class="ccsec"><div class="cchd"><span>Greenhand guides (${G.guides.length})</span></div>${G.guides.length ? G.guides.map(g => { const cs = g.characters || []; return `<div class="ccgi"><b>${onEsc(cs.map(c => c.name).join(', ') || g.accountId)}</b> <span class="ccnote">since ${onEsc(new Date(g.since).toLocaleDateString())}</span> ${help && cs.length ? ccBtn('on-gmguide', 'Remove guide', { id: cs[0].id, on: '0' }, 'sm') : ''}</div>`; }).join('') : '<p class="ccnote">No guides yet. Choose a trusted, experienced player under Online now and press Make guide.</p>'}</div>`;
}
function onAccountHtml() {
  const A = ON.account; if (!A) return ON.busy ? '<p class="ccnote">Loading…</p>' : '';
  if (A.guest) return guestAccountHtml(A);
  const prov = A.providers || {}; const linked = new Set(A.identities.map(i => i.provider));
  const reauth = A.recentAuth ? '<p class="ccnote">You signed in recently: sensitive changes are unlocked for a few minutes.</p>'
    : `<form class="onform onreauth" data-f="reauth">${linked.has('email') ? onField('on-repw', 'Confirm it is you: current password', 'password', 'autocomplete="current-password" maxlength="72"') + '<button class="ccb sm" type="submit">Confirm</button>' : ''}${[...linked].filter(p => p !== 'email' && prov[p]).map(p => ccBtn('on-reauthp', 'Confirm with ' + ON_PROV_NAME[p], { p }, 'sm')).join('')}</form>`;
  const pv = ['google', 'apple', 'discord'].filter(p => prov[p] || linked.has(p)).map(p => `<div class="ccgi"><b>${ON_PROV_NAME[p]}</b> ${linked.has(p) ? `<span class="ccbadge">linked</span> ${A.canUnlink ? ccBtn('on-unlink', 'Unlink', { p }, 'sm', A.recentAuth ? '' : ' disabled') : ''}` : ccBtn('on-link', 'Link', { p }, 'sm', A.recentAuth ? '' : ' disabled')}</div>`).join('');
  return `<div class="ccsec"><div class="cchd"><span>Profile</span></div><form class="onform" data-f="profile">${onField('on-dname', 'Display name', 'text', `${ON_KB_NAME} maxlength="32" value="${onEsc(A.displayName || '')}"`)}<button class="ccb sm" type="submit">Save</button></form>
      <div class="cckv"><span>Email</span><b>${onEsc(A.email || '—')} ${A.emailVerified ? '<span class="ccbadge">verified</span>' : '<span class="ccbadge">not verified</span>'}</b>${A.emailIsRelay ? '<span></span><b class="ccnote">An Apple private relay address: mail reaches you through Apple.</b>' : ''}<span>Character slots</span><b>${A.characterSlots} per realm</b></div></div>
    <div class="ccsec"><div class="cchd"><span>Security</span></div>${reauth}
      <div class="ccgi"><b>Email and password</b> ${linked.has('email') ? '<span class="ccbadge">linked</span>' : '<span class="ccnote">not set</span>'}</div>${pv}
      ${linked.has('email') ? `<form class="onform" data-f="password">${onField('on-npw', 'New password', 'password', 'autocomplete="new-password" minlength="10" maxlength="72"')}<button class="ccb sm" type="submit"${A.recentAuth ? '' : ' disabled'}>Change password</button></form>` : ''}
      <div class="ccrow">${ccBtn('on-logoutall', 'Sign out on every device', {}, 'sm')}<a class="ccb sm" href="/api/account/export" download>Download my data</a></div></div>
    <div class="ccsec ondanger"><div class="cchd"><span>Delete account</span></div><p class="ccnote">Deletes your online characters, their items and your sign-in for good. Offline saves in this browser are not affected.</p>
      ${A.canDelete ? `<form class="onform" data-f="delacct">${onField('on-delphrase', 'Type DELETE MY ACCOUNT', 'text', 'autocomplete="off" ' + ON_KB_NAME + ' maxlength="40"')}<button class="ccb sm" type="submit"${A.recentAuth ? '' : ' disabled'}>Delete my account</button></form>` : '<p class="ccnote">Account deletion is not configured on this server yet.</p>'}</div>`;
}
function onHtmlOnce(el, html) { if (el.dataset.h === html && el.firstChild) return; el.innerHTML = html; el.dataset.h = html; }   // redrawn only on change: a button under a finger stays
function onLobbyPaint() {
  const el = $('#onlobby'); const L = ON.lobby; if (!el || !L) return;
  const h2 = $('#onpage h2'), line = L.status === 'waiting' || L.line && L.line.go && L.status !== 'ended' && !L.character; if (h2) h2.textContent = line ? 'The realm is full' : 'Entering the world';
  if (line) { onHtmlOnce(el, onLineHtml(L, ccBtn('on-leave', 'Leave the line', {}, 'sm'))); return; }
  if (L.status === 'art') { if (h2) h2.textContent = 'Loading the world'; el.innerHTML = `<p>${ENVOK ? 'Raising the hills and the towns of Anniabreen.' : "The first visit fetches the game's pictures. Your browser keeps them, so the next one is quick."}</p><div style="height:14px;border:1px solid #6a4a1a;border-radius:7px;overflow:hidden;background:rgba(0,0,0,.18)"><i id="onartbar" style="display:block;height:100%;width:0;background:#8a5a1a;transition:width .2s"></i></div><p class="ccnote" role="status"><span id="onartpc"></span></p>${ccBtn('on-leave', 'Back', {}, 'sm')}`; return; }
  const me = L.character;
  const st = { connecting: 'Connecting…', reconnecting: 'Reconnecting…', connected: 'Connected', ended: 'Disconnected' }[L.status];
  el.innerHTML = `${L.note && L.status !== 'connected' ? `<p class="onmsg" role="status">${onEsc(L.note)}</p>` : ''}${(L.notices || []).map(t => `<p class="onmsg" role="status"><b>Game Master:</b> ${onEsc(t)}</p>`).join('')}<div class="onstat"><span class="ondot ${L.status}"></span><b>${st}</b>${L.rtt != null ? `<span class="ccnote">${L.rtt} ms</span>` : ''}${L.tick != null ? `<span class="ccnote">tick ${L.tick}</span>` : ''}${ccBtn('on-leave', 'Back', {}, 'sm')}${L.status === 'ended' && !L.stop ? '' : L.status === 'ended' ? ccBtn('on-play', 'Reconnect', { id: L.id }, 'sm') : ''}</div>
    <div class="onlobby"><section><h3>You</h3>${me ? onPresenceCard({ name: me.name, appearance: me.appearance, town: me.startingTown, title: me.title }, true) + `<p class="ccnote">${me.items ? me.items.length : 0} items held by the server · ${onEsc(me.startingTownName || '')}</p>` : '<p class="ccnote">…</p>'}</section></div>`;
  onDrawPortraits();
}
const onPresenceCard = (p, me) => `<div class="onperson${me ? ' me' : ''}" data-name="${onEsc(p.name)}"><canvas class="onport" width="80" height="104" data-look="${onEsc(JSON.stringify(p.appearance || {}))}" role="img" aria-label="${onEsc(p.name)}"></canvas><div><b>${onEsc(p.name)}</b><span class="ccnote">${onEsc(p.title || '')}${p.town && CR.TOWN[p.town] ? ' · ' + onEsc(CR.TOWN[p.town].n) : ''}</span>${p.connected === false ? '<span class="ccnote">reconnecting…</span>' : ''}</div></div>`;
/* anticheat audit 2026-12-18: Cloudflare Turnstile ("I am human") on email sign-in, sign-up and password reset, only when the server
   names a site key (/api/config captcha; server/src/auth/captcha.ts). Cloudflare's script is fetched the first time a form needs it;
   each drawing of a form gets a fresh widget, and a token is spent on one request (the server checks it with Cloudflare). */
const ONCAP = { loading: null, token: '' };
function onCaptchaOn() { return !!(ON.cfg && ON.cfg.captcha && ON.cfg.captcha.siteKey); }
function onCaptchaHtml(action) { return onCaptchaOn() ? `<div class="oncap" data-act="${action}" style="margin:8px 0;min-height:65px"></div>` : ''; }
function onCaptchaLoad() {
  if (window.turnstile) return Promise.resolve(); if (ONCAP.loading) return ONCAP.loading;
  return ONCAP.loading = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = () => res(); sc.onerror = () => { ONCAP.loading = null; rej(new Error('captcha')); }; document.head.appendChild(sc); });
}
function onCaptchaMount() {
  const els = [...document.querySelectorAll('#ccin .oncap:not([data-on]), #gkeepw .oncap:not([data-on])')]; if (!els.length || !onCaptchaOn()) return;
  ONCAP.token = '';
  onCaptchaLoad().then(() => { for (const el of els) { if (!el.isConnected || el.dataset.on) continue; el.dataset.on = '1';
    try { window.turnstile.render(el, { sitekey: ON.cfg.captcha.siteKey, action: el.dataset.act, theme: 'dark', callback: t => { ONCAP.token = t; }, 'expired-callback': () => { ONCAP.token = ''; }, 'error-callback': () => { ONCAP.token = ''; } }); } catch (e) { console.warn('captcha', e); } } })
    .catch(() => { for (const el of els) if (el.isConnected) el.textContent = 'The "I am human" check could not load. Check your connection, then reopen this page.'; });
}
function onCaptchaBody(body) {
  if (!onCaptchaOn()) return body;
  if (!ONCAP.token) throw { message: 'Please finish the "I am human" check first.' };
  body.captchaToken = ONCAP.token; ONCAP.token = ''; return body;
}
/* characters stand as the world draws them (ccFigure, animated by ccAnimate); the plain pixel figure only where no 3D sheets load */
function onDrawPortraits() { onCaptchaMount(); document.querySelectorAll('#ccin canvas.onport').forEach(cv => { try { const look = CR.normalizeLook(JSON.parse(cv.dataset.look || '{}')); cv._look = look; if (!ccFigure(cv, look, 0)) drawDoll(cv, look); } catch (e) { } }); ccStartAnim(); }

/* ---- events (delegated from the title screen's listeners in src/creation-ui.js) ---- */
async function onClick(c, d) {
  if (c === 'on-prov') return document.getElementById('on-betaok') ? onAct(async () => { await onBetaSend(); location.assign('/api/auth/oauth/' + d.p + (sfFrom().from ? '?from=' + encodeURIComponent(sfFrom().from) : '')); }) : undefined;   // a plain link to the provider start: the browser navigates (with the beta code asked for, the code goes first)
  if (c === 'on-home') { onLobbyClose(true); CCD.screen = 'home'; ccRender('[data-c=online]'); return; }
  if (c === 'on-home' || c === 'on-view') ON.reg = null;   // what was typed at sign-up is not kept past this
  if (c === 'on-fixmail') return onFixMail();
  if (c === 'on-showpw') { onShowPw(d); return; }
  if (c === 'on-view') { ON.view = d.v; if (d.v === 'register') sfStep('form'); ON.betaAsk = false; ON.err = ''; ON.msg = ''; ccRender(onFocusFor()); return; }
  if (c === 'on-again') return onOpen();
  if (c === 'on-roster') { ON.err = ''; ON.msg = ''; return onLoadRoster(); }
  if (c === 'on-account') { ON.err = ''; ON.msg = ''; return onLoadAccount(); }
  if (c === 'on-keep') { ON.view = 'register'; ON.err = ''; ON.msg = ''; sfStep('form'); ccRender(onFocusFor()); onCaptchaMount(); return; }
  if (c === 'on-gm') { ON.err = ''; ON.msg = ''; return onLoadGm(); }
  if (c === 'on-new') return onNewCharacter();
  if (c === 'on-play') return onPlay(d.id);
  if (c === 'on-leave') return onLobbyClose(false);
  if (c === 'on-del') { ON.confirmDel = d.id; ccRender('#on-delname'); onDrawPortraits(); return; }
  if (c === 'on-delno') { ON.confirmDel = null; ccRender(); onDrawPortraits(); return; }
  return onAct(async () => {
    if (c === 'on-logout') { onLobbyClose(true); await onApi('POST', '/api/auth/logout', {}); ON.session = null; ON.view = 'signin'; ON.msg = 'Signed out.'; ON.roster = null; ON.account = null; return; }
    if (c === 'on-resend') return onResend();
    if (c === 'on-logoutall') { await onApi('POST', '/api/auth/logout-all', {}); ON.session = null; ON.view = 'signin'; ON.msg = 'Signed out on every device.'; return; }
    if (c === 'on-gmout') { await onApi('POST', '/api/gm/logout', {}); ON.session.gm = false; ON.msg = 'GM tools locked.'; return onLoadGm(); }
    if (c === 'on-gmhw') { const r = await onApi('POST', '/api/gm/hearthwake', { mode: d.m }); ON.msg = `Hearthwake ${r.on ? 'is running' : 'is not running'} (${r.mode}); told ${r.sent} online.`; return onLoadGm(); }
    if (c === 'on-gmguide') { const r = await onApi('POST', '/api/gm/guides', { characterId: d.id, on: d.on === '1' }); ON.msg = r.changed ? (r.guide ? 'Now a guide.' : 'No longer a guide.') : 'Nothing changed.'; return onLoadGm(); }   // UOR-9c
    if (c === 'on-evstop') { const r = await onApi('POST', '/api/gm/events/stop', { eventId: d.ev }); ON.msg = `Event stopped: ${r.creatures} creatures, ${r.heralds} heralds and ${r.decor} props gone.`; return onLoadGm(); }   // SBX-8
    if (c === 'on-evdespawn') { const r = await onApi('POST', '/api/gm/events/despawn', { eventId: d.ev, group: d.g }); ON.msg = `${r.removed} gone.`; return onLoadGm(); }
    if (c === 'on-evhgone') { await onApi('POST', '/api/gm/events/herald/remove', { eventId: d.ev, herald: d.h }); ON.msg = 'Herald gone.'; return onLoadGm(); }
    if (c === 'on-evdgone') { await onApi('POST', '/api/gm/events/decor/remove', { eventId: d.ev, decor: d.d }); ON.msg = 'Prop taken away.'; return onLoadGm(); }
    if (c === 'on-gmhide') { const r = await onApi('POST', '/api/gm/hide', { on: d.on === '1' }); ON.msg = r.unseen ? 'You are unseen. Any act shows you.' : 'You are seen again.'; return onLoadGm(); }
    if (c === 'on-suspall') { ON.gm.suspAll = !ON.gm.suspAll; return onLoadGm(); }   // PL-03-06
    if (c === 'on-sxfill') { ON.gm.sxname = d.n; ON.msg = 'Name filled into the mute/suspend form below.'; ccRender(); const el = document.getElementById('on-sxform'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); return; }
    if (c === 'on-gmenrol') { ON.gm.enrol = await onApi('POST', '/api/gm/mfa/enroll', {}); ON.msg = ''; return; }   // PL-11-02
    if (c === 'on-gmkick') { await onApi('POST', '/api/gm/kick', { characterId: d.id }); ON.msg = 'Removed from the realm.'; return onLoadGm(); }
    if (c === 'on-pgclaim') { await onApi('POST', `/api/gm/pages/${+d.id}/claim`, {}); ON.msg = 'Page claimed. The player is told.'; return onLoadGm(); }   // MP-08d
    if (c === 'on-pggoto') { await onApi('POST', `/api/gm/pages/${+d.id}/goto`, {}); ON.msg = 'Your character is there.'; return onLoadGm(); }
    if (c === 'on-pgunstick') { const r = await onApi('POST', `/api/gm/pages/${+d.id}/unstick`, {}); ON.msg = 'Sent to ' + r.town + '.'; return onLoadGm(); }
    if (c === 'on-restore') { await onApi('POST', `/api/characters/${d.id}/restore`, {}); ON.msg = 'Character restored.'; return onLoadRoster(); }
    if (c === 'on-link' || c === 'on-reauthp') { const r = await onApi('POST', `/api/auth/oauth/${d.p}/${c === 'on-link' ? 'link' : 'reauth'}`, {}); location.assign(r.url); return; }
    if (c === 'on-unlink') { await onApi('POST', `/api/account/unlink/${d.p}`, {}); ON.msg = 'Sign-in method removed.'; return onLoadAccount(); }
  });
}
async function onAct(fn) {
  if (ON.busy) return; ON.busy = true; ON.err = ''; const keepMsg = ON.msg;
  const typed = ON.view === 'gm' ? [...document.querySelectorAll('#ccin input:not([type=password]), #ccin select')].filter(e => e.id).map(e => [e.id, e.value]) : [];   // a refused Game Master form keeps what was typed
  try { await fn(); } catch (e) { ON.msg = ''; ON.err = e.message || 'Something went wrong.'; if (e.code === 'gm_reauth' && ON.gm) ON.gm.reauth = true; if (e.status === 401 && ON.view !== 'signin') { ON.session = null; ON.view = 'signin'; } }
  ON.busy = false; if (ON.msg === keepMsg && ON.err) ON.msg = ''; if (CCD.screen === 'online') { ccRender(); onDrawPortraits(); if (ON.view === 'lobby') onLobbyPaint(); if (ON.err) for (const [id, v] of typed) { const e = document.getElementById(id); if (e) e.value = v; } }
}
const onMailOk = m => /^\S+@\S+\.\S+$/.test(m.trim()), ON_MAIL_ERR = { message: 'Enter your email address, such as name@example.com.', at: 'on-email' };
async function onSubmit(form) {
  const f = form.dataset.f, v = id => { const el = form.querySelector('#' + id); return el ? el.value : ''; };
  /* a refused form is drawn again: what was typed stays (it used to be wiped, the email too) and the field to mend has the focus */
  const typed = ['signin', 'register', 'forgot', 'reset'].includes(f) ? [...form.querySelectorAll('input[id]')].map(i => [i.id, i.type === 'checkbox' ? i.checked : i.value]) : [], view = ON.view;
  let at = null;
  await onAct(async () => { try {
    ON.msg = '';
    if (f === 'signin') { if (!v('on-email') || !v('on-pw')) throw { message: 'Enter your email and password.' }; await onBetaSend(true); let r; try { r = await onApi('POST', '/api/auth/login', onCaptchaBody({ email: v('on-email'), password: v('on-pw') })); } catch (e) { if (e.code === 'beta_code_required') { ON.betaAsk = true; e.at = onBetaCode() ? 'on-beta' : 'on-betaok'; e.message = onAuthMsg(e.code); } throw e; } ON.betaAsk = false; ON.betaVal = null; ON.reg = null; ON.session = null; if (r.kept) ON.msg = ON_KEPT; await onRefreshSession(); if (ON.unsure) return onStuck(); if (r.csrfToken && ON.session) ON.session.csrfToken = r.csrfToken; return onLoadRoster(); }
    if (f === 'register') {
      if (!onMailOk(v('on-email'))) throw ON_MAIL_ERR; if (v('on-pw').length < 10) throw { message: 'The password needs at least 10 characters.', at: 'on-pw' };
      const body = { email: v('on-email').trim(), password: v('on-pw') };
      const fix = onMailFix(body.email); if (fix && ON.askedMail !== body.email) { ON.askedMail = body.email; throw { message: `Did you mean ${fix}? Correct it, or press “Create account” again to keep it as typed.`, at: 'on-email' }; }
      if (ON.reg && onResendLeft() && JSON.stringify(ON.reg.body) === JSON.stringify(body)) { ON.view = 'sent'; return; }   // nothing was changed: the e-mail asked for a moment ago stands
      await onBetaSend(); const beta = ON.betaVal; await onApi('POST', '/api/auth/register', onCaptchaBody(Object.assign(sfFrom(), body))); ON.reg = { body, beta }; ON.betaVal = null; ON.view = 'sent'; onResendWait(); return;
    }
    if (f === 'forgot') { if (!onMailOk(v('on-email'))) throw ON_MAIL_ERR; const r = await onApi('POST', '/api/auth/recover', onCaptchaBody({ email: v('on-email') })); ON.msg = r.message; ON.view = 'signin'; return; }
    if (f === 'reset' || f === 'password') {
      const pw = v(f === 'reset' ? 'on-pw' : 'on-npw'); if (pw.length < 10) throw { message: 'The password needs at least 10 characters.' };
      await onApi('POST', '/api/auth/password', { password: pw }); await onRefreshSession(); ON.msg = 'Your password has been changed.'; return f === 'reset' ? onLoadRoster() : onLoadAccount();
    }
    if (f === 'gmlogin') { if (!v('on-gmpw')) throw { message: 'Enter the Game Master password.' }; const code = v('on-gmcode').replace(/\s/g, ''); await onApi('POST', '/api/gm/login', Object.assign({ password: v('on-gmpw') }, code ? { code } : {})); ON.session.gm = true; ON.gm.reauth = false; ON.msg = 'Welcome, Game Master.'; return onLoadGm(); }
    if (f === 'gmmfa') { const code = v('on-gmmfa').replace(/\s/g, ''); if (!/^\d{6}$/.test(code)) throw { message: 'Enter the 6-digit code.' }; await onApi('POST', '/api/gm/mfa/confirm', { factorId: ON.gm.enrol.factorId, code }); ON.gm.enrol = null; ON.msg = 'Authenticator set up. Now unlock GM tools with the password.'; return onLoadGm(); }   // PL-11-02
    if (f === 'gmsusp') { const id = +form.dataset.id, note = v('on-susp-' + id).trim(); if (note.length < 3) throw { message: 'Write what you found in a few words.' }; await onApi('POST', `/api/gm/suspicions/${id}/review`, { note }); ON.msg = 'Marked reviewed.'; return onLoadGm(); }   // PL-03-06
    if (f === 'gmlift') { const id = +form.dataset.id, why = v('on-sxlift-' + id).trim(); if (why.length < 8) throw { message: 'Give the reason in a sentence.' }; await onApi('POST', `/api/gm/sanctions/${id}/lift`, { reason: why }); ON.msg = 'Lifted.'; return onLoadGm(); }   // PL-11-01
    if (f === 'gmsanction') { const kind = v('on-sxkind'), name = v('on-sxname').trim(), why = v('on-sxwhy').trim(); if (!name) throw { message: 'Name the character.' }; if (why.length < 8) throw { message: 'Give the reason in a sentence.' };   // PL-11-01
      const b = { kind, characterName: name, reason: why }; if (kind !== 'ban') b.minutes = Math.max(1, Math.round((+v('on-sxhours') || 0) * 60));
      await onApi('POST', '/api/gm/sanctions', b); ON.gm.sxname = null; ON.msg = kind === 'mute' ? 'Muted.' : kind === 'ban' ? 'Banned.' : 'Suspended.'; return onLoadGm(); }
    if (f === 'pgclose') { const id = +form.dataset.id, note = v('on-pgnote-' + id).trim(), reply = v('on-pgreply-' + id).trim(); if (note.length < 3) throw { message: 'Write what was done in a few words.' }; await onApi('POST', `/api/gm/pages/${id}/close`, Object.assign({ note }, reply ? { reply } : {})); ON.msg = 'Page closed.'; return onLoadGm(); }   // MP-08d
    if (f === 'evstart') { const n = v('on-evnew').trim(); if (n.length < 3) throw { message: 'Name the event.' }; await onApi('POST', '/api/gm/events', { name: n }); ON.msg = 'Event started.'; return onLoadGm(); }   // SBX-8
    if (f === 'evspawn') { const ev = form.dataset.ev, why = v('on-evloot-' + ev).trim(), b = Object.assign({ eventId: ev, type: v('on-evtype-' + ev).trim(), count: Math.max(1, Math.min(20, +v('on-evn-' + ev) || 1)) }, onGmAt(v('on-evat-' + ev)));
      if (v('on-evname-' + ev).trim()) b.name = v('on-evname-' + ev).trim(); if (why) { b.loot = 'normal'; b.reason = why; }
      { const hue = v('on-evhue-' + ev).trim().toLowerCase(); if (hue) { if (!SF_RAREHUES.ok(b.type, hue)) throw { message: `A ${b.type || 'creature'} can wear: ${SF_RAREHUES.eligible(SF, b.type) ? SF_RAREHUES.list(b.type).join(', ') : 'no rare coat'}.` }; b.hue = hue; } }   // owner 12-19: a rare coat for an event (shared/rarehues.js)
      const r = await onApi('POST', '/api/gm/events/spawn', b); ON.msg = `Group ${r.group}: ${r.spawned} raised.`; return onLoadGm(); }
    if (f === 'evherald') { const ev = form.dataset.ev, h = v('on-evh-' + ev), b = { eventId: ev, line: v('on-evline-' + ev).trim(), every: Math.max(0, +v('on-evevery-' + ev) || 0) };
      if (!b.line) throw { message: 'Write the line.' }; if (h) b.herald = h; else { Object.assign(b, onGmAt(v('on-evhat-' + ev))); if (v('on-evhname-' + ev).trim()) b.name = v('on-evhname-' + ev).trim(); }
      await onApi('POST', '/api/gm/events/herald', b); ON.msg = 'The herald cries it.'; return onLoadGm(); }
    if (f === 'evdecor') { const ev = form.dataset.ev; await onApi('POST', '/api/gm/events/decor', Object.assign({ eventId: ev, kind: v('on-evkind-' + ev) }, onGmAt(v('on-evdat-' + ev)))); ON.msg = 'Set out.'; return onLoadGm(); }
    if (f === 'evchest') { const ev = form.dataset.ev, why = v('on-evwhy-' + ev).trim(); if (why.length < 8) throw { message: 'Give the reason in a sentence.' };
      const b = Object.assign({ eventId: ev, requestId: crypto.randomUUID(), reason: why, items: onGmItems(v('on-evitems-' + ev)) }, onGmAt(v('on-evcat-' + ev))); if (v('on-evcname-' + ev).trim()) b.name = v('on-evcname-' + ev).trim();
      const r = await onApi('POST', '/api/gm/events/chest', b); ON.msg = 'Chest set out (journal ' + String(r.tx).slice(0, 8) + ').'; return onLoadGm(); }
    if (f === 'gmgive') { const name = v('on-gvname').trim(), why = v('on-gvwhy').trim(), itemDef = onGmItemId(v('on-gvitem')), qty = Math.max(1, Math.floor(+v('on-gvqty')) || 1), where = v('on-gvbox');
      if (!name) throw { message: 'Write the character\'s name.' }; if (why.length < 8) throw { message: 'Give the reason in a sentence.' };
      const ch = await onApi('GET', '/api/gm/characters?name=' + encodeURIComponent(name));
      await onApi('POST', '/api/gm/grant', { characterId: ch.characterId, itemDef, qty, container: where, reason: why, requestId: crypto.randomUUID() });
      ON.msg = `Gave ${qty} × ${SF.ITEMS[itemDef].n} to ${ch.name}, into the ${where === 'bank' ? 'bank' : 'backpack'}.`; return onLoadGm(); }
    if (f === 'gmsay') { const t = v('on-gmsay').trim(); if (!t) throw { message: 'Write a message first.' }; const r = await onApi('POST', '/api/gm/broadcast', { text: t }); ON.msg = `Sent to ${r.sent} online.`; return onLoadGm(); }
    if (f === 'reauth') { await onApi('POST', '/api/auth/reauth', { password: v('on-repw') }); return onLoadAccount(); }
    if (f === 'profile') { const n = v('on-dname').trim(); await onApi('PATCH', '/api/account', { displayName: n || null }); ON.msg = 'Saved.'; return onLoadAccount(); }
    if (f === 'delete') { await onApi('POST', `/api/characters/${form.dataset.id}/delete`, { confirmName: v('on-delname') }); ON.confirmDel = null; ON.msg = 'Character deleted. You can restore it for ' + ON_PURGE + ' days.'; return onLoadRoster(); }
    if (f === 'delacct') { await onApi('DELETE', '/api/account', { confirm: v('on-delphrase') }); ON.session = null; ON.account = null; ON.roster = null; ON.view = 'signin'; ON.msg = 'Your account has been deleted.'; return; }
  } catch (e) { at = (e && e.at) || null; throw e; } });
  if (!ON.err || ON.view !== view) return;
  for (const [id, val] of typed) { const el = document.getElementById(id); if (!el) continue; if (el.type === 'checkbox') el.checked = val; else if (!el.value) el.value = val; }
  /* the reason stands right above the field to mend: at the head of the form a phone had it scrolled away, and the button seemed to do nothing */
  const el = at && document.getElementById(at), err = document.querySelector('#ccin .onerr'), box = el && el.closest('.ccfield, .ccchk'); if (err && box) box.before(err);
  if (el) el.focus({ preventScroll: true }); if (err && err.scrollIntoView) err.scrollIntoView({ block: box ? 'center' : 'nearest' });
}
/* the live world, for the online client's collision (shared/collision.js) and for tools/export-world.py, which exports it for
   the server. Doors are opened first: the world is exported with every door open, as the game starts; each kit doorway goes in
   as [x, y, axis, collider] in DOORS order, so a door is named by its index on both sides (MP-05-01b). Which doors stand
   closed online is the server's (welcome doors, then door messages). */
function onWorldSource() {
  for (const d of DOORS) if (!d.open) setDoor(d, true);
  const rects = []; const seen = new Set(); for (const a of ECOL.values()) for (const r of a) if (!seen.has(r)) { seen.add(r); rects.push(r); }
  /* the stairs the game takes you up and down (game.js worldTick): a dungeon stair works on a stair tile (T.SD, T.SU), a house stair
     wherever src/storeys.js put it; on a tile the house stair wins, then the first link, as worldTick picks (MP-05-01) */
  const stairs = []; for (const o of STAIRS) { const k = o.y * W + o.x, house = STOREY_STAIRK.size && STOREY_STAIRK.get(k) === o; if (house || map[k] === T.SD || map[k] === T.SU) stairs.push([o.x, o.y, o.to.x, o.to.y, house ? 1 : 0]); }
  stairs.sort((a, b) => b[4] - a[4]);   // stable: house stairs first, each kind in STAIRS order
  const doors = DOORS.map(d => [d.x, d.y, d.axis === 'z' ? 1 : 0, d.col[0], d.col[1], d.col[2], d.col[3]]);
  const sight = []; rects.forEach((r, i) => { if (SIGHT_R.has(r)) sight.push(i); });   // O-01: the colliders that are sight walls (town kit walls and corners)
  return { W, H, tiles: map, blk: BLK, soft: SOFT, rects, stairs, doors, sight, ecol: ECOL, setDoors: open => { for (const d of DOORS) setDoor(d, open); }, shrines: SHRINES.map(s => ({ id: s.id, x: s.x, y: s.y })),
    gameStand: (x, y) => canStand({ kind: 'player' }, x, y),
    monStand: (x, y) => canStand({ kind: 'mon' }, x, y),
    population: onPopulationSource,
    economy: onEconomySource,
    resources: onResourceSource,
    townsfolk: onTownsfolkSource,
    folkShelters: onFolkShelters,   // MP-04-02b: where a frightened townsperson runs, and what they say
    folkSeats: onFolkSeats,         // MP-04-02c: the inns' chairs
    folkStoreys: onFolkStoreys,     // MP-04-02e: the upper floors' stairs, for the townsfolk who sleep upstairs
    trader: onTraderSource,         // MP-04-01b: the travelling merchant, his markets and the cart road
    adventurers: onAdventurersSource,   // MP-04-04d: the wandering adventurers, their homes and hunting grounds
    advTowns: onAdvTownsSource,         // MP-04-04e part 2: the roads between their towns, newcomers' homes
    expeditions: onExpeditionsSource,   // MP-04-04e part 3: the Sunken Bell's levels and stairs, and the way to it from each town
    roadlife: onRoadlifeSource,         // Living World part 2: the bards' venues and roads, the criers' posts, the encounter grid
    keepers: onKeeperRoutines,          // MP-04-02h: the keepers' own routines at their posts (Brega's forge, the veteran's drill, the fiddler's sets)
    folkLines: () => JSON.parse(JSON.stringify(LIFE_LINES)),
    townSpawns: () => Object.fromEntries(CR.TOWNS.map(t => [t.id, CR.townReady(t.id, { shrines: SHRINES, npcs: ANN.npcs, stand: (x, y) => canStand({ kind: 'player' }, x, y) })])) };
}
/* MP-04-02 (Living World step 4, townsfolk): every townsperson with a daily routine for the server, exported by
   tools/export-world.py into server/data/townsfolk.json. Who: the scheduled townsfolk of src/townlife.js, src/mynoc-people.js and
   src/abeerdoom-life.js (LIFE.npcs with a schedule), except those who keep a counter online (the same rule as onEconomySource:
   they stay at their posts), the guards (they wait for law, MP-04-03), the travelling merchant and his guard (their own export, onTraderSource, MP-04-01b) and anyone
   standing a fixed post or a guard shift. The King's Rest's lodgers (src/storeys.js) are in since MP-04-02e. What: the actor id (the wardrobe dresses them by it, as offline), name, role, town,
   home, and for each block of the day [from, to, act, spots]: where the game's own lifePlace sends them for that block, worked
   out with the clock set to the middle of the block. A wandering block (wander, stroll) gets four spots, the stops the game
   would pick in turn (MP-04-02g: so does an Abeerdoom work block, dock, tend or serve); an Abeerdoom porter's haul gets the legs of the round in order (ABL_LEGS: the ship, customs, the King's
   Warehouse, the market drop; MP-04-02d). Everyone chooses in LIFE.npcs order with the earlier ones' choices for that hour already made, so a crowd
   spreads out as it does offline. A bed upstairs (src/storeys.js storeyBedFor) is exported where it is, in its pocket
   (MP-04-02e: the server walks them up the stair, onFolkStoreys). The clock, the goals and the stroll counters are put back afterwards; the game is left as it was. */
const ON_FOLK_WANDER = { wander: 1, stroll: 1 };
const ON_FOLK_ABL_WORK = { dock: 1, tend: 1, serve: 1 };   // MP-04-02g: Abeerdoom's work at a place moves on between spots of it (abeerdoom-life.js ablDo, L.sn)
function onTownsfolkSource() {
  const keeper = e => !!(MERCHANT_ROLES[e.role] || onShop(e.role) || onTeacher(e.role) || onGiver(e.role));
  const list = LIFE.npcs.filter(e => e.life && Array.isArray(e.life.sched) && e.actorId && !e.gone && !e.adv && !e.dev && !keeper(e) &&
    e.role !== 'guard' && e.life.prof !== 'guard' && e.life.prof !== 'trader' && !e.life.escort && !e.life.fixed && e.life.shift === undefined);
  const saved = LIFE.npcs.map(o => [o, o.life && o.life.goal, o.life && o.life.sn, o.life && o.life.wn, o.id]), gt0 = GT;
  /* MP-04-02e: the King's Rest's lodgers are made last (src/storeys.js), so their actor numbers follow however many creatures the
     wilds rolled before them; their places (lifeSpot, the inn of the day) are worked out with a fixed number instead, put back after */
  for (const e of list) if (e.life.prof === 'lodger') e.id = 5e5 + STOREY_LODGERS.indexOf(e);
  /* the clock at hour h of day 3, whatever the game's clock said at load: Abeerdoom's inns take turns by the day (src/abeerdoom-life.js 'hall') */
  const sph = WS.clock.secondsPerHour(), off = (WS.clock.dayAt(0) - 1) * 24 + WS.clock.hourAt(0), setHour = h => { GT = (48 + h - off) * sph; };
  const mid = b => b[0] < b[1] ? (b[0] + b[1]) / 2 : ((b[0] + b[1] + 24) / 2) % 24;
  const r2 = v => Math.round(v * 100) / 100, out = [], spotsOf = new Map();
  const spotsClear = (l, q) => !levelAt(Math.floor(q.x), Math.floor(q.y)) && l.every(s => Math.hypot(s[0] - q.x, s[1] - q.y) > .6);
  const upstairs = p => p.x >= STOREY_SEA.x0 && p.x <= STOREY_SEA.x1 && p.y >= STOREY_SEA.y0 && p.y <= STOREY_SEA.y1;
  try {
    for (const e of list) {
      const L = e.life, blocks = [], mine = [], open = [];
      for (let i = 0; i < L.sched.length; i++) {
        const b = L.sched[i], h = mid(b); setHour(h);
        for (const o of LIFE.npcs) if (o.life) o.life.goal = null;   // the earlier townsfolk stand where they chose for this hour
        for (const o of out) { const k = SIM.scheduleAt(o.sched, h); const s = k && spotsOf.get(o.id)[k.i]; if (s) { const t = list.find(x => x.actorId === o.id); t.life.goal = { x: s[0][0], y: s[0][1], nx: s[0][2], ny: s[0][3] }; } }
        const potter = !ON_FOLK_WANDER[b[2]] && !(L.town === 'abeerdoom' && ON_FOLK_ABL_WORK[b[2]]) && b[2] !== 'trade' && b[3] !== 'bed' && LIFE_POTTER[b[2]];   // 2026-12-11: a standing block (the evening at the hall, a muster, a shift at work) gets stops near its place, as offline pottering does (townlife.js lifePotter)
        const n = ON_FOLK_WANDER[b[2]] || (L.town === 'abeerdoom' && ON_FOLK_ABL_WORK[b[2]]) ? 4 : b[2] === 'haul' && L.town === 'abeerdoom' ? ABL_LEGS.length : 1, spots = [];
        for (let k = 0; k < n; k++) {
          L.sn = k; L.wn = k; let p;
          if (b[3] === 'bed') p = storeyBedFor(e) || L.home;   // MP-04-02e: the bed upstairs where the house has one (src/abeerdoom-life.js ablPlace 'bed')
          else if (n > 1 && b[2] === 'haul') p = lifeSpot(e, ablAnchor(ABL_LEGS[k]), 1.2);   // MP-04-02d: the porter's round, leg by leg (abeerdoom-life.js ablDo 'haul')
          else if (b[3] === 'market' && n > 1) { const G = lifeTownGeo(L.town); p = lifeSpot(e, G.market, G.market.r, k); }
          else p = lifePlace(e, b[3]);
          if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || (upstairs(p) && b[3] !== 'bed') || levelAt(Math.floor(p.x), Math.floor(p.y))) p = L.home;
          if (!canStand({ kind: 'npc' }, p.x, p.y)) continue;
          spots.push([r2(p.x), r2(p.y)].concat(p.nx !== undefined ? [p.nx, p.ny] : []));
        }
        if (!spots.length) spots.push([r2(L.home.x), r2(L.home.y)]);
        if (potter && spots.length === 1) {   // up to three more spots around the first, each a step or two away from the others
          const a = { x: spots[0][0], y: spots[0][1] };
          for (let k = 1; k <= 6 && spots.length < 4; k++) { const q = lifePotterSpot(e, a, potter, k); if (q && !levelAt(Math.floor(q.x), Math.floor(q.y)) && spots.every(s => Math.hypot(s[0] - q.x, s[1] - q.y) > .6)) spots.push([r2(q.x), r2(q.y)]); }
        }
        mine.push(spots); blocks.push([r2(b[0]), r2(b[1]), b[2], spots.map(s => [s[0], s[1]])]);
        if ((ON_FOLK_WANDER[b[2]] || !insideBuild(spots[0][0], spots[0][1])) && !upstairs({ x: spots[0][0], y: spots[0][1] })) open.push(i);   // 2026-12-24: spent in the open (the talk of it, and the rain)
      }
      spotsOf.set(e.actorId, mine);
      const steps = onFolkSteps(e);
      /* 2026-12-24, the rain (townlife.js lifeRained, lifeRoof): where this person goes when it rains while they stroll, eat or meet in the open:
         a free spot indoors at an inn or a hall with a few more beside it, or home. Those before them stand at theirs already */
      let rain = null;
      if (open.some(i => SF_FOLKTALK.RAIN_OUT[L.sched[i][2]])) {
        setHour(19); for (const o of LIFE.npcs) if (o.life) o.life.goal = null;
        for (const o of out) if (o.rain) list.find(x => x.actorId === o.id).life.goal = { x: o.rain.spots[0][0], y: o.rain.spots[0][1] };
        const p = lifeRoof(e), inn = p !== L.home, l = [[r2(p.x), r2(p.y)]];
        for (let k = 1; k <= 8 && l.length < 4; k++) { const q = lifePotterSpot(e, p, inn ? LIFE_POTTER.social : LIFE_POTTER.home, k); if (q && spotsClear(l, q)) l.push([r2(q.x), r2(q.y)]); }
        rain = { act: inn ? 'social' : 'home', spots: l };
      }
      out.push({ id: e.actorId, name: e.name, role: e.role, prof: L.prof, town: L.town, home: [r2(L.home.x), r2(L.home.y)], sched: L.sched.map(b => [r2(b[0]), r2(b[1]), b[2], b[3]]), blocks, steps, open, rain });
    }
  } finally {
    GT = gt0;
    for (const [o, g, sn, wn, id] of saved) { o.id = id; if (o.life) { o.life.goal = g; o.life.sn = sn; o.life.wn = wn; } }
  }
  return out.map(o => Object.assign({ id: o.id, name: o.name, role: o.role, prof: o.prof, town: o.town, home: o.home, blocks: o.blocks }, o.steps ? { steps: o.steps } : {}, o.open.length ? { out: o.open } : {}, o.rain ? { rain: o.rain } : {}));
}
/* MP-04-02f: the spots of a routine inside a block (src/mynoc-people.js mypDo), by act: Mynoc's forge apprentice fetches between
   the rack at the forge's door and the hearth (mypFetchSpots). Only standable ground, and only both ends or none. */
function onFolkSteps(e) {
  if (e.life.prof !== 'apprentice' || e.life.town !== 'mynoc' || typeof mypFetchSpots !== 'function') return null;
  const f = mypFetchSpots(), r2 = v => Math.round(v * 100) / 100, l = [f.rack, f.hearth].filter(p => p && canStand({ kind: 'npc' }, p.x, p.y) && !levelAt(Math.floor(p.x), Math.floor(p.y)));
  return l.length === 2 ? { fetch: l.map(p => [r2(p.x), r2(p.y)]) } : null;
}
/* MP-04-02h (the keepers' own routines online): the keepers who keep a counter online and have a routine of their own offline
   (src/mynoc-people.js mypDo): Brega's forge, the veteran's drill, the fiddler's sets. Online they keep their counter all day, as
   an old-school vendor does (the post never shuts for a meal or the night); in the blocks of their day that are a routine they do
   it at their post: { key (the counter's post key, economy.json), name, town, blocks [from, to, act] (only the routine's blocks),
   steps }. steps.forge is Brega's round as mypDo walks it, in order: the forge's hearth, the anvil, the slack tub, each
   [x, y, seconds there, 1 for the hammer's swing]; a spot more than 6 m from her post is left out, as mypDo leaves it, and one a
   character could not stand on (the server's footing, canStand({ kind: 'player' }), is a little stricter than a townsperson's) is
   moved to the nearest point within 1 m that one can (none: left out, and she stays at the spot before it for that step, as mypDo
   does when it cannot go there). The server finds the way between the spots itself. */
const ON_KEEPER_ACTS = { forge: 1, drill: 1, rehearse: 1, perform: 1 };
function onKeeperRoutines() {
  const posts = onEconomySource().posts, r2 = v => Math.round(v * 100) / 100, out = [];
  const stand = (x, y) => canStand({ kind: 'player' }, x, y) && !levelAt(Math.floor(x), Math.floor(y));
  const ok = (p, c) => { if (!p || !canStand({ kind: 'npc' }, p.x, p.y) || Math.hypot(p.x - c.x, p.y - c.y) >= 6) return null; if (stand(p.x, p.y)) return p;
    for (let r = .1; r <= 1.001; r += .1) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (stand(x, y)) return { x, y }; }
    return null; };
  for (const e of LIFE.npcs) {
    if (!e.life || !Array.isArray(e.life.sched) || !e.actorId || e.gone || e.adv || e.dev) continue;
    const post = posts.find(p => p.name === e.name && p.town === e.life.town); if (!post) continue;
    const blocks = e.life.sched.filter(b => ON_KEEPER_ACTS[b[2]]).map(b => [r2(b[0]), r2(b[1]), b[2]]); if (!blocks.length) continue;
    const r = { key: post.key, name: e.name, town: e.life.town, blocks };
    if (blocks.some(b => b[2] === 'forge') && typeof mypAnchor === 'function') {   // mypDo 'forge': cyc 0 the hearth, 1 the anvil (7 + 5 s, the hammer), 2 the slack tub
      const st = k => { const s = STATIONS.find(s => s.town === e.life.town && s.k === k); return s ? { x: s.x + .5, y: s.y + 1.4 } : null; };
      let last = null; const round = [[st('forge'), 7, 0], [st('anvil'), 12, 1], [mypAnchor('slack_tub'), 7, 0]].map(([p, t, sw]) => { const q = ok(p, post) || last; last = q; return q ? [r2(q.x), r2(q.y), t, sw] : null; });   // a spot left out: she stays where the last one took her for its time, as mypDo
      if (round.every(Boolean)) r.steps = { forge: round };
    }
    out.push(r);
  }
  return out.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}
/* MP-04-02b (fear and shelter online): the buildings a frightened townsperson runs to when home is far (townlife.js lifePlace
   'shelter': home within 45 m, else the nearest building of their town), per town: each building's centre, or the nearest point
   round it one can stand on (a table can stand on the centre); none upstairs or in a dungeon level. */
function onFolkShelters() {
  const towns = [...new Set(LIFE.npcs.filter(e => e.life && e.life.town).map(e => e.life.town))].sort(), r2 = v => Math.round(v * 100) / 100, out = {};
  const ok = (x, y) => canStand({ kind: 'npc' }, x, y) && !levelAt(Math.floor(x), Math.floor(y)) && !(x >= STOREY_SEA.x0 && x <= STOREY_SEA.x1 && y >= STOREY_SEA.y0 && y <= STOREY_SEA.y1);
  for (const id of towns) {
    const list = [];
    for (const b of lifeTownGeo(id).blds) {
      let p = ok(b.cx, b.cy) ? [b.cx, b.cy] : null;
      for (let r = .5; !p && r <= 3; r += .5) for (let k = 0; k < 8 && !p; k++) { const a = k * Math.PI / 4, x = b.cx + Math.cos(a) * r, y = b.cy + Math.sin(a) * r; if (ok(x, y)) p = [x, y]; }
      if (p) list.push([r2(p[0]), r2(p[1])]);
    }
    out[id] = list;
  }
  return out;
}
/* MP-04-02c (meals at the chairs online): every inn chair the game furnishes (src/mynoc.js annInnFurnish, ANN.seatMap) as
   [x, y, tx, ty]: where a patron sits and the point of the table he faces (townlife.js lifeSit). None upstairs or in a dungeon level. */
function onFolkSeats() {
  const r2 = v => Math.round(v * 100) / 100, out = [];
  for (const c of (ANN.seatMap ? ANN.seatMap.values() : [])) {
    if (!canStand({ kind: 'npc' }, c.x, c.y) || levelAt(Math.floor(c.x), Math.floor(c.y)) || (c.x >= STOREY_SEA.x0 && c.x <= STOREY_SEA.x1 && c.y >= STOREY_SEA.y0 && c.y <= STOREY_SEA.y1)) continue;
    out.push([r2(c.x), r2(c.y), r2(c.tx), r2(c.ty)]);
  }
  return out;
}
/* MP-04-02e (beds upstairs online): every upper floor with a stair (src/storeys.js STOREYS) as { id, foot, landing, box }: the
   foot's front on the street, the top step in the pocket (the two ends of its STAIRS links) and the pocket's box [x0, y0, x1, y1].
   The server walks a sleeper to the foot, takes the stair in one step (as storeyVia does offline) and walks on in the pocket. */
function onFolkStoreys() {
  const r2 = v => Math.round(v * 100) / 100;
  return STOREYS.filter(st => st.stair && st.foot0 && st.landing).map(st => ({ id: st.id, foot: [r2(st.foot0.x), r2(st.foot0.y)], landing: [r2(st.landing.x), r2(st.landing.y)], box: [st.px0, st.py0, st.px1, st.py1] }));
}
/* MP-04-01b (Living World step 7): the travelling merchant for the server (src/townlife.js traderThink, src/ambush.js), exported by
   tools/export-world.py into server/data/townsfolk.json `trader`: who he is (Tobin, his actor id: the wardrobe dresses him by it),
   his route, where he stands at each market (lifeSpot round the town's market, as traderThink picks it) and where Hale, his caravan
   guard, stands beside him there; what his cart carries (SHOPS.trader, for SIM.traderCargo); and the cart road from each market to
   the next, worked out once with the game's own search (navRequest's: the same passable ground, step rule, road-preferring cost and
   node limit traderThink's lifeGo uses; smoothed by SIM.smoothPath with navClear). The server walks him along that road, so the
   trip takes as long online as offline and nothing has to search a 400,000-node box in the server's tick. The goals the spot choice
   reads are cleared and put back afterwards; the game is left as it was. Null when the game has no merchant. */
function onTraderSource() {
  const t = LIFE.trader, h = LIFE.escort; if (!t || !t.life) return null;
  const r2 = v => Math.round(v * 100) / 100, L = t.life, saved = LIFE.npcs.map(o => [o, o.life && o.life.goal]);
  try {
    for (const o of LIFE.npcs) if (o.life) o.life.goal = null;
    const markets = {}, beside = {}, roads = {};
    for (const id of L.route) {
      const G = lifeTownGeo(id), p = lifeSpot(t, G.market, 5), q = lifeSpot({ id: 78 }, p, 2.5);
      markets[id] = [r2(p.x), r2(p.y)]; beside[id] = canStand({ kind: 'npc' }, q.x, q.y) ? [r2(q.x), r2(q.y)] : markets[id];
    }
    const o = { doors: true }, pass = navPass(o), pad = 40;
    for (let i = 0; i < L.route.length; i++) {
      const a = L.route[i], b = L.route[(i + 1) % L.route.length], A = markets[a], B = markets[b];
      const [sx, sy] = navSnap(Math.floor(A[0]), Math.floor(A[1])), [gx, gy] = navSnap(Math.floor(B[0]), Math.floor(B[1]));
      const s = SIM.newSearch({ sx, sy, gx, gy, passable: pass, canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: 400000, goalR: 1.5,
        bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
      let st; do st = s.step(1e6); while (st === 'running');
      if (st !== 'found') return null;
      /* string-pulled over the tile centres from market to market, a corner kept wherever the straight line would touch a wall, a
         trunk or a tile the search refuses (navClear) or anywhere a body cannot stand (canStand, which the server's collision equals):
         every point of the road is ground he can walk */
      const pts = [A].concat(s.path.slice(1, -1).map(([x, y]) => [x + .5, y + .5]), [B]), clear = navClear(pass, o);
      const free = (p, q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 6)); for (let k = 0; k <= n; k++) if (!canStand({ kind: 'npc' }, p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)) return false;
        return clear(Math.floor(p[0]), Math.floor(p[1]), Math.floor(q[0]), Math.floor(q[1])); };
      const road = [pts[0]]; let i0 = 0;
      while (i0 < pts.length - 1) { let j = pts.length - 1; while (j > i0 + 1 && !free(pts[i0], pts[j])) j--; road.push(pts[j]); i0 = j; }
      roads[a + '>' + b] = road.map(([x, y]) => [r2(x), r2(y)]);
    }
    return { id: t.actorId, name: t.name, role: t.role, prof: 'trader', town: L.route[0], route: L.route.slice(), markets, beside, roads,
      shop: (SHOPS.trader || []).slice(), escort: h ? { id: h.actorId, name: h.name, role: h.role } : null, raid: onRaidSource() };
  } finally { for (const [e, g] of saved) if (e.life) e.life.goal = g; }
}
/* MP-04-01c (Living World step 7, src/ambush.js): the raids on the merchant for the server, exported with him (townsfolk.json
   trader.raid): the camp that raids (Brigand's Rest, AMB_CAMP), the ambush point on his road (ambSpot: SIM.ambushSpot over the cart
   road, snapped to walkable ground, as offline) and the way down from the camp to it, worked out once with the game's own search
   (navTo's passable ground with avoidProt, as ambWalk asks for) and string-pulled over standable ground as the road is. The raiders
   walk that way out and back. Null without the camp or a way down. */
function onRaidSource() {
  const c = typeof ambCamp === 'function' ? ambCamp() : null, sp = c && ambSpot(); if (!c || !sp) return null;
  const r2 = v => Math.round(v * 100) / 100, o = { doors: false, avoidProt: true }, pass = navPass(o), pad = 30;
  const [sx, sy] = navSnap(Math.floor(c.x), Math.floor(c.y), 4), [gx, gy] = navSnap(Math.floor(sp.x), Math.floor(sp.y), 4);
  const s = SIM.newSearch({ sx, sy, gx, gy, passable: pass, canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: 200000, goalR: 1.5,
    bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
  let st; do st = s.step(1e6); while (st === 'running');
  if (st !== 'found') return null;
  const pts = s.path.map(([x, y]) => [x + .5, y + .5]), clear = navClear(pass, o);
  const free = (p, q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 6)); for (let k = 0; k <= n; k++) if (!canStand({ kind: 'mon' }, p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)) return false;
    return clear(Math.floor(p[0]), Math.floor(p[1]), Math.floor(q[0]), Math.floor(q[1])); };
  const path = [pts[0]]; let i0 = 0;
  while (i0 < pts.length - 1) { let j = pts.length - 1; while (j > i0 + 1 && !free(pts[i0], pts[j])) j--; path.push(pts[j]); i0 = j; }
  return { camp: AMB_CAMP, spot: [r2(sp.x), r2(sp.y)], path: path.map(([x, y]) => [r2(x), r2(y)]) };
}
/* MP-04-04d (Living World step 6, src/adventurers.js): the wandering adventurers for the server, exported by tools/export-world.py into
   server/data/townsfolk.json `adventurers`. Who: the lawful adventurers of SIM.ADV_ROSTER as advPopulate makes them (the outlaws of
   the Ashfen camp wait for their own step), their actor id (the wardrobe dresses them by it), name, archetype, home town, courage,
   body and cloth, and where each stands in its town (its home, advMake's lifeSpot round the market). Where they hunt: advPickGround's
   rule over the spawners rather than the creatures of the moment (so the export is the same on every load): a spawner of a creature
   that fights back, not a boss, not in a dungeon or on protected ground, ADV_CFG.hunt.min to .max from the town's centre, no harder
   than the adventurer's power + 5, scored as advPickGround scores a creature; one ground per 25 m. For the best few, the way there
   from its home, worked out once with the game's own search (ADV_NAV's passable ground, doors open) and string-pulled over standable
   ground as the merchant's road is; a ground with no way to it is left out (advTravel's 'bad' ground). The server walks them along
   that way, so nothing searches in its tick. Grounds are chosen with no player near (the offline 50 m rule is the server's). */
const ON_ADV_GROUNDS = 4;
/* MP-04-04d: the road watch, one more ground for an adventurer of a town on the merchant's route: a point of his cart road
   ON_ADV_WATCH metres from the ambush point, on the town's side, within AMB_CFG.help of it (so a cry from there is heard), and the
   way to it. Offline an adventurer hears Tobin only if its hunt happens to take it within 45 m of the road out there; online, those
   of Mynoc and Vespar sometimes go and watch the road while he is on it (adventurers.ts). Null without the merchant or the point. */
const ON_ADV_WATCH = 14;
function onRoadWatch(town, home, o, pass, free) {
  const t = LIFE.trader, sp = t && t.life && t.life.route.includes(town) && typeof ambSpot === 'function' ? ambSpot() : null; if (!sp) return null;
  const road = ambRoad(), G = advGeo(town), r2 = v => Math.round(v * 100) / 100;
  const dir = Math.hypot(road[0][0] - G.center.x, road[0][1] - G.center.y) < Math.hypot(road[road.length - 1][0] - G.center.x, road[road.length - 1][1] - G.center.y) ? -1 : 1;
  let i = sp.i, acc = 0; while (i + dir >= 0 && i + dir < road.length && acc < ON_ADV_WATCH) { acc += Math.hypot(road[i + dir][0] - road[i][0], road[i + dir][1] - road[i][1]); i += dir; }
  const g = navSnap(Math.floor(road[i][0]), Math.floor(road[i][1]), 4); if (!g || !canStand({ kind: 'npc' }, g[0] + .5, g[1] + .5)) return null;
  const [sx, sy] = navSnap(Math.floor(home[0]), Math.floor(home[1])), [gx, gy] = g, pad = 40;
  const S = SIM.newSearch({ sx, sy, gx, gy, passable: pass, canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: 400000, goalR: 1.5,
    bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
  let st; do st = S.step(1e6); while (st === 'running');
  if (st !== 'found') return null;
  const pts = [home].concat(S.path.slice(1).map(([x, y]) => [x + .5, y + .5])), path = [pts[0]]; let i0 = 0;
  while (i0 < pts.length - 1) { let j = pts.length - 1; while (j > i0 + 1 && !free(pts[i0], pts[j])) j--; path.push(pts[j]); i0 = j; }
  const end = path[path.length - 1];
  if (Math.hypot(end[0] - sp.x, end[1] - sp.y) > SIM.AMB_CFG.help - 5) return null;
  return { x: r2(end[0]), y: r2(end[1]), key: 'road', type: null, diff: 0, road: true, path: path.map(([x, y]) => [r2(x), r2(y)]) };
}
function onAdventurersSource() {
  if (typeof ADV === 'undefined' || !ADV.list.length) return [];
  const r2 = v => Math.round(v * 100) / 100, C = SIM.ADV_CFG, o = { doors: true }, pass = navPass(o), clear = navClear(pass, o), pad = 40, out = [];
  const free = (p, q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 6)); for (let k = 0; k <= n; k++) if (!canStand({ kind: 'npc' }, p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)) return false;
    return clear(Math.floor(p[0]), Math.floor(p[1]), Math.floor(q[0]), Math.floor(q[1])); };
  for (const e of ADV.list) {
    const A = e.adv; if (!A) continue;   // MP-04-04e part 3: the Ashfen outlaws too (town 'camp', advGeo's camp), with their crime ('murderer' or 'thief')
    const G = advGeo(A.town), cap = advPower(e), home = [r2(e.home.x), r2(e.home.y)], cands = [];
    for (const s of SPAWNS) {
      const d = MON[s.type]; if (s.quest || !d || d.boss || d.named || s.boss || ((s.starterMoved || s.ringMoved || s.bandMoved) && !s.max && !s.nightMax) || ecoP(s.type).temper === 'passive') continue;
      if (levelAt(Math.floor(s.x), Math.floor(s.y)) || protAt(s.x, s.y)) continue;
      const dd = Math.hypot(s.x - G.center.x, s.y - G.center.y); if (dd < C.hunt.min || dd > C.hunt.max) continue;
      const diff = d.diff || 30; if (diff > cap + 5) continue;
      cands.push({ s, diff, sc: 1 - Math.abs(cap - 10 - diff) / 100 - dd / 400 - (ecoP(s.type).temper === 'timid' ? .3 : 0) });
    }
    cands.sort((a, b) => b.sc - a.sc || (a.s.key < b.s.key ? -1 : 1));
    const grounds = [];
    for (const c of cands) {
      if (grounds.length >= ON_ADV_GROUNDS) break;
      if (grounds.some(g => Math.hypot(g.x - c.s.x, g.y - c.s.y) < 25)) continue;
      const [sx, sy] = navSnap(Math.floor(home[0]), Math.floor(home[1])), g = navSnap(Math.floor(c.s.x), Math.floor(c.s.y), 4); if (!g) continue; const [gx, gy] = g;
      if (!canStand({ kind: 'npc' }, gx + .5, gy + .5)) continue;
      const S = SIM.newSearch({ sx, sy, gx, gy, passable: pass, canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: 200000, goalR: 1.5,
        bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
      let st; do st = S.step(1e6); while (st === 'running');
      if (st !== 'found') continue;
      const pts = [home].concat(S.path.slice(1).map(([x, y]) => [x + .5, y + .5])), path = [pts[0]]; let i0 = 0;
      while (i0 < pts.length - 1) { let j = pts.length - 1; while (j > i0 + 1 && !free(pts[i0], pts[j])) j--; path.push(pts[j]); i0 = j; }
      const end = path[path.length - 1];
      grounds.push({ x: r2(end[0]), y: r2(end[1]), key: c.s.key, type: c.s.type, diff: c.diff, path: path.map(([x, y]) => [r2(x), r2(y)]) });
    }
    const rw = onRoadWatch(A.town, home, o, pass, free); if (rw) grounds.push(rw);
    for (const g of grounds) if (g.path.length < 2) g.path.push(g.path[0].slice());
    out.push(Object.assign({ id: e.actorId, name: e.name, style: A.key, town: A.town, courage: A.courage, body: A.body, cloth: A.D.cloth, home, grounds }, A.crim ? { crim: A.crim } : {}));
  }
  return out;
}
/* MP-04-04e part 3: dungeon expeditions (src/expeditions.js) for the server, exported into townsfolk.json expeditions. The registry's
   dungeons as expRegisterBell builds them (the Sunken Bell: its three levels, the first one's way in the first stair STAIRS has onto
   it), each level's box (LEVELS, LV square), its power (EXP_CFG.power by depth) and its stairs: up (the tile, and where it lands) and
   down (the tile, where it lands); the mouth (the surface stair, where it lands on level 1, and where its way back up lands); and
   from each lawful adventurers' town's hub the way to the mouth, searched once with the game's own search (navTo's passable ground,
   doors open) and string-pulled over standable ground, as the roads between the towns. A town with no way (Moonglen, an island:
   offline the travel graph's boat) sends no expeditions online. Inside a level the server searches the level's box itself. */
function onExpeditionsSource() {
  if (typeof ADV === 'undefined' || !ADV.list.length || typeof LEVELS === 'undefined') return null;
  const r2 = v => Math.round(v * 100) / 100, o = { doors: true }, pass = navPass(o), clear = navClear(pass, o);
  const free = (p, q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 6)); for (let k = 0; k <= n; k++) if (!canStand({ kind: 'npc' }, p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)) return false;
    return clear(Math.floor(p[0]), Math.floor(p[1]), Math.floor(q[0]), Math.floor(q[1])); };
  const way = (A, B) => {
    const [sx, sy] = navSnap(Math.floor(A[0]), Math.floor(A[1])), [gx, gy] = navSnap(Math.floor(B[0]), Math.floor(B[1])), pad = 120;
    const S = SIM.newSearch({ sx, sy, gx, gy, passable: pass, canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: 4000000, goalR: 1.5,
      bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
    let st; do st = S.step(1e6); while (st === 'running');
    if (st !== 'found') return null;
    const pts = [A].concat(S.path.slice(1, -1).map(([x, y]) => [x + .5, y + .5]), [B]), path = [pts[0]]; let i0 = 0;
    while (i0 < pts.length - 1) { let j = pts.length - 1; while (j > i0 + 1 && !free(pts[i0], pts[j])) j--; path.push(pts[j]); i0 = j; }
    return path.map(([x, y]) => [r2(x), r2(y)]);
  };
  const lv = (x, y) => levelAt(Math.floor(x), Math.floor(y)), pt = (x, y) => [r2(x), r2(y)];
  const bell = LEVELS.filter(L => L.dg === 'bell').sort((a, b) => a.id - b.id); if (!bell.length) return null;
  const levels = [], ids = bell.map(L => L.id);
  for (let i = 0; i < bell.length; i++) {
    const L = bell[i], from = i ? bell[i - 1].id : 0, into = STAIRS.find(s => lv(s.to.x, s.to.y) === L.id && lv(s.x + .5, s.y + .5) === from); if (!into) return null;
    const up = STAIRS.find(s => lv(s.x + .5, s.y + .5) === L.id && s.x === Math.floor(into.to.x) && lv(s.to.x, s.to.y) === from);   // the way back up stands where the way down lands
    const down = i < bell.length - 1 ? STAIRS.find(s => lv(s.x + .5, s.y + .5) === L.id && lv(s.to.x, s.to.y) === bell[i + 1].id) : null; if (!up || (i < bell.length - 1 && !down)) return null;
    levels.push({ id: L.id, box: [L.x0, L.y0, L.x0 + LV, L.y0 + LV], power: SIM.EXP_CFG.power[Math.min(i, SIM.EXP_CFG.power.length - 1)],
      entry: pt(into.to.x, into.to.y + .4), from: pt(into.x + .5, into.y + .5), up: pt(up.x + .5, up.y + .5), upTo: pt(up.to.x, up.to.y + .4),
      down: down ? pt(down.x + .5, down.y + .5) : null, downTo: down ? pt(down.to.x, down.to.y + .4) : null });
  }
  const mouth = levels[0].from, out = levels[0].upTo, ways = {};
  const hubs = {}; for (const e of ADV.list) if (e.adv && !e.adv.crim && !hubs[e.adv.town]) hubs[e.adv.town] = [r2(e.home.x), r2(e.home.y)];
  for (const t of Object.keys(hubs).sort()) { const w = way(hubs[t], out); if (w) ways[t] = w; }
  return { dungeons: [{ id: 'bell', n: 'the Sunken Bell', levels, mouth, out, ways, ids }] };
}
/* MP-04-04e part 2: moving on to another town (src/adventurers.js advThink 'On to …', §8 travelling between cities) for the server,
   exported into townsfolk.json advTowns. Each adventurers' town's hub is its first adventurer's home; up to three homes for newcomers
   stand beside it (a free straight step from it); each adventurer's way from its home to its town's hub and the road between every two
   hubs ('a>b' with a before b) are searched once with the game's own search (navTo's passable ground, doors open) and string-pulled over
   standable ground, as the cart road. A road the search cannot find is left out (nobody moves that way): Moonglen is an island, reached
   by boat, so only Mynoc and Vespar have one between them. */
function onAdvTownsSource() {
  if (typeof ADV === 'undefined' || !ADV.list.length) return null;
  const r2 = v => Math.round(v * 100) / 100, o = { doors: true }, pass = navPass(o), clear = navClear(pass, o);
  const free = (p, q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 6)); for (let k = 0; k <= n; k++) if (!canStand({ kind: 'npc' }, p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)) return false;
    return clear(Math.floor(p[0]), Math.floor(p[1]), Math.floor(q[0]), Math.floor(q[1])); };
  const way = (A, B, pad, nodes) => {
    if (Math.hypot(A[0] - B[0], A[1] - B[1]) < .01) return [A, B.slice()];
    if (free(A, B)) return [A, B];
    const [sx, sy] = navSnap(Math.floor(A[0]), Math.floor(A[1])), [gx, gy] = navSnap(Math.floor(B[0]), Math.floor(B[1]));
    const S = SIM.newSearch({ sx, sy, gx, gy, passable: pass, canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: nodes, goalR: 1.5,
      bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
    let st; do st = S.step(1e6); while (st === 'running');
    if (st !== 'found') return null;
    const pts = [A].concat(S.path.slice(1, -1).map(([x, y]) => [x + .5, y + .5]), [B]), path = [pts[0]]; let i0 = 0;
    while (i0 < pts.length - 1) { let j = pts.length - 1; while (j > i0 + 1 && !free(pts[i0], pts[j])) j--; path.push(pts[j]); i0 = j; }
    return path.map(([x, y]) => [r2(x), r2(y)]);
  };
  const advs = ADV.list.filter(e => e.adv && !e.adv.crim), hubs = {}, guests = {}, toHub = {}, roads = {};
  for (const e of advs) if (!hubs[e.adv.town]) hubs[e.adv.town] = [r2(e.home.x), r2(e.home.y)];
  const towns = Object.keys(hubs).sort();
  for (const t of towns) {
    const h = hubs[t], out = [];
    for (let k = 0; k < 24 && out.length < 3; k++) { const ang = k * 2.39996, d = 1.4 + (k % 4) * .4, p = [r2(h[0] + Math.cos(ang) * d), r2(h[1] + Math.sin(ang) * d)];
      if (free(h, p) && out.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 1) && advs.every(x => Math.hypot(x.home.x - p[0], x.home.y - p[1]) > 1)) out.push(p); }
    guests[t] = out;
  }
  for (const e of advs) { const w = way([r2(e.home.x), r2(e.home.y)], hubs[e.adv.town], 30, 200000); if (w) toHub[e.actorId] = w; }
  for (let i = 0; i < towns.length; i++) for (let j = i + 1; j < towns.length; j++) { const w = way(hubs[towns[i]], hubs[towns[j]], 60, 1500000); if (w) roads[towns[i] + '>' + towns[j]] = w; }
  return { hubs, guests, toHub, roads };
}
/* the counters for the server (Server Economy v1), exported by tools/export-world.py: every banker and shopkeeper the offline
   game places (game.js populate, anniabreen.js, frontier.js) at the post they keep (where they work: a townsperson with a daily
   life at their workplace, everyone else at home; the travelling merchant, who has none, is left out), what each kind of shop
   sells (game.js SHOPS after every addition) and the price list (SF.PRICES of the build, the very table the offline counters
   use). Since Server Trainers v1 also every teacher who is not a shopkeeper (game.js teachesHere: a role in SK.TRAINERS; the
   guards, who patrol, are left out) as a 'trainer' post, and which skills each role teaches (SK.TRAINERS). Keepers in the Sunken
   Bell levels are left out (not reachable online). */
const onTeacher = r => !!(SF.SK.TRAINERS[r] && !SHOPS[r] && !MERCHANT_ROLES[r] && r !== 'guard');
/* MP-05-10b: the Quay's guild officers who only give work (game.js GUILDS without a town: Dena the assaymaster, Mara the quay smith)
   keep a 'quest' post: their counter is the guild panel */
const onGiver = r => r === 'quaywarden' || GUILDS.some(G => !G.town && !G.later && G.npc === r);   // MP-05-10c: Quaywarden Brann gives A Light for the Quay
/* MP-08h-02 (player housing): the architect (Mynoc's master builder, Oswin Marl) keeps a counter online only, selling the surveyor's
   rod off the living market's shelf and, outside it, a deed for every plan that can be placed now at the plan's price (src/rules.js
   SF.addDeeds; the server adds the deeds, server/src/world/economy.ts deedStock); offline he stays a townsperson with no shop */
const ON_SHOP_ONLINE = { architect: () => [SF_HOUSING.SURVEY_ROD] };
const onShop = r => !!(SHOPS[r] || ON_SHOP_ONLINE[r]);
/* UOR-1e: the boat captains and ferry crews (anniabreen.js annTalk, abeerdoom.js abTalk) keep a 'boat' post: a tap sails (voyage { at })
   on the route their role names (ANN.routes by id), to the end farther from where they stand */
const ON_BOAT_ROUTE = { ferry: 'ferry', boat: 'moon', packet: 'packet', royalboat: 'royal' };
/* PL-09-01: the court and crown officers of Abeerdoom (abeerdoom.js AB_SAY, abAudience) who only talk keep a 'talk' post; without
   it the throne room stood empty online and a new character's first errand (abObjective) could never be done */
const ON_TALK_ROLES = new Set(['king', 'chamberlain', 'herald', 'customs', 'harbour', 'clerk', 'priest']);
const onTalker = e => e.town === 'abeerdoom' && ON_TALK_ROLES.has(e.role);
const onCaptain = r => !!ON_BOAT_ROUTE[r] && !SHOPS[r] && !MERCHANT_ROLES[r] && !SF.SK.TRAINERS[r];
function onEconomySource() {
  const posts = [], seen = new Set();
  for (const e of ents) {
    if (e.kind !== 'npc' || !(MERCHANT_ROLES[e.role] || onShop(e.role) || onTeacher(e.role) || onGiver(e.role) || onCaptain(e.role) || onTalker(e)) || e.role === 'trader' || e.adv || e.dev) continue;
    const h = (e.life && e.life.work) || e.home || e; const x = Math.round(h.x * 100) / 100, y = Math.round(h.y * 100) / 100;
    if (!(x >= 0 && y >= 0 && x < W && y < H)) continue;
    const key = e.role + '|' + e.name; if (seen.has(key)) continue; seen.add(key);
    const kind = MERCHANT_ROLES[e.role] ? 'bank' : onShop(e.role) ? 'shop' : onTeacher(e.role) ? 'trainer' : onCaptain(e.role) ? 'boat' : onTalker(e) ? 'talk' : 'quest';
    posts.push(Object.assign({ key, role: e.role, kind, name: e.name, x, y, town: e.town || null }, kind === 'boat' ? { route: ON_BOAT_ROUTE[e.role] } : {}));
  }
  posts.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  const shops = {}; for (const r of [...Object.keys(SHOPS), ...Object.keys(ON_SHOP_ONLINE)].sort()) shops[r] = (SHOPS[r] || ON_SHOP_ONLINE[r]()).filter(id => SF.ITEMS[id] && SF.PRICES[id] !== undefined);
  const prices = {}; for (const id of Object.keys(SF.PRICES).sort()) if (SF.ITEMS[id] && Number.isFinite(SF.PRICES[id])) prices[id] = SF.PRICES[id];
  const trainers = {}; for (const r of [...new Set(posts.map(p => p.role))].sort()) if (SF.SK.TRAINERS[r]) trainers[r] = SF.SK.TRAINERS[r].slice();
  return { posts, shops, prices, trainers, train: { cap: SF.SK.TRAIN_CAP, price: SF.SK.TRAIN_PRICE }, reach: 4 };
}
/* the resource nodes for the server (MP-04-05 / MP-05-04), exported by tools/export-world.py: one byte per tile, row by row,
   0 for none, else kind | tier << 2 (kind 1 mining, 2 lumberjacking, 3 forage; tier 0-3 game.js nodeTier). Every tile the
   offline game gathers from is in it (game.js nodeAt: trees, rock faces, the four forage grounds, the King's Mine mountainside
   and floor), with the grade the game gives it; the dungeon levels whose rock faces roll from their own ore table
   (SF.DUNGEON_ORE, game.js newNode) as [x0, y0, size, zone]; what each forage tile gives (game.js NODE_OUT). Fishing needs no
   node: any water tile (shared/collision.js WATER), grade 0 within 120 tiles of the Quay, else 1 (game.js finishGather). */
function onResourceSource() {
  const KIND = { mining: 1, lumberjacking: 2, forage: 3 }, layer = new Uint8Array(W * H); let nodes = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = nodeAt(x, y); if (!n || !KIND[n.skill]) continue;
    layer[y * W + x] = KIND[n.skill] | (Math.max(0, Math.min(3, nodeTier(x, y))) << 2); nodes++;
  }
  const levels = LEVELS.filter(L => SF.DUNGEON_ORE[L.zone]).map(L => [L.x0, L.y0, LV, L.zone]);
  const forage = {}; for (const t of Object.keys(NODE)) if (NODE[t] === 'forage') forage[t] = NODE_OUT[t];
  let b64 = ''; for (let i = 0; i < layer.length; i += 0x8000) b64 += String.fromCharCode.apply(null, layer.subarray(i, i + 0x8000));
  /* MP-05-05: the crafting stations (game.js STATIONS: forge, anvil, workbench, alchemy still, cooking fire) as [kind, x, y], sorted;
     a campfire a player lights (Camping) is not one of them */
  const camp = new Set(CAMPS.map(c => c.st)), stations = STATIONS.filter(s => !camp.has(s) && ['forge', 'anvil', 'bench', 'still', 'fire'].includes(s.k)).map(s => [s.k, s.x, s.y])
    .sort((a, b) => a[1] - b[1] || a[2] - b[2] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  /* MP-05-09b: the world's chests (game.js CHESTS as the world makes them; a dug treasure chest is not one of them) as
     [x, y, tier, trapMin, mimic] (trapMin: a dungeon's floor for its chests' traps; the traps themselves are rolled by the server), sorted; and Liar's Keep's reveal levers [x, y, zone] and false walls [zone, x, y] (src/liarskeep.js) */
  const chests = [...CHESTS.values()].filter(c => !c.treasure).map(c => [c.x, c.y, c.tier, c.trapMin || 0, c.mimic ? 1 : 0]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const LKs = typeof LK !== 'undefined' ? LK : { levers: [], falseWalls: {} }, levers = LKs.levers.map(l => [l.x, l.y, l.zone]), walls = [];
  for (const z of Object.keys(LKs.falseWalls).sort()) for (const [x, y] of LKs.falseWalls[z]) walls.push([z, x, y]);
  const pockets = LEVELS.map(L => [L.x0, L.y0, LV, L.zone]);   // MP-05-06b: every dungeon level, where no rune takes a mark (server/src/world/travel.ts)
  return { W, H, nodes, layer: btoa(b64), levels, forage, water: T.WA, fishing: { x: 92, y: 300, r: 120 }, stations, chests, devices: { CH: T.CH, CF: T.CF, FP: T.FP, TR: T.TR, levers, walls }, fixtures: onFixtureSource(), pockets, summons: onSummonSource(), wades: onWadeSource(), quests: onQuestSource(), inns: onInnSource(), watch: onWatchSource(), voyages: onVoyageSource(), housing: onHousingSource(), banner: typeof bwExport === 'function' ? bwExport() : null };
}
/* MP-08h-01 (player housing, docs/design/HOUSING.md section 4.1): where a house may stand, as one reason byte per tile
   (shared/housing.js H.R; 0: a footprint or margin tile may stand there), from the game's own world. The tile itself: dry open ground (grass, dirt, sand) with nothing on it that a player cannot walk through; not a
   dungeon level, a storey pocket or its sea, nor the old Saltmarsh island (kept for the future lawless haven). Then 25 m from any
   guarded ground, the new players' grounds round Abeerdoom's gates (WILDS_STARTER.safe), and 12 m from a road, a spawner's home or a
   camp, a resource node, and a shrine, stair, dungeon mouth or outpost, station, counter or quest post and cemetery. Only fixed
   things: other houses and anyone standing there are the server's live checks (H.canPlace). tools/export-world.py writes the
   bytes to server/data/housing.bin.gz and the counts with its hash to resources.json `housing`. */
function onHousingSource() {
  const HS = SF_HOUSING, R = HS.R, N = W * H, base = new Uint8Array(N), town = new Uint8Array(N), road = new Uint8Array(N), node = new Uint8Array(N);
  const open = new Set([T.G, T.DI, T.SA]), roadT = new Set([T.RD, T.BR, T.SBR]), waterT = new Set([T.WA, T.SH]);
  const sea = typeof STOREY_SEA !== 'undefined' ? STOREY_SEA : null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = map[i];
    if (PROT[i] === 1) town[i] = 1;
    if (roadT.has(t)) road[i] = 1;
    { const n = nodeAt(x, y); if (n && n.skill) node[i] = n.skill === 'lumberjacking' ? 2 : 1; }
    let r = 0;
    if (levelAt(x, y) || VOID[i] || storeyOf(x, y) || (sea && x >= sea.x0 && x <= sea.x1 && y >= sea.y0 && y <= sea.y1)) r = R.pocket;
    else if (waterT.has(t)) r = R.water;
    else if (roadT.has(t)) r = R.road;
    else if (x < SW && y < SW) r = R.island;
    else if (!open.has(t) || BLK[t] || ECOL.has(i) || DOORK.has(i) || !canStand({ kind: 'player' }, x + .5, y + .5)) r = R.ground;
    base[i] = r;
  }
  /* a lone tree is only in the way of its own tile; a grove (HS.GROVE trees within 3 m) is a resource node like an ore face */
  { const G = HS.GROVE, sat = new Int32Array((W + 1) * (H + 1)), S = (x, y) => sat[y * (W + 1) + x];
    for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += node[y * W + x] === 2 ? 1 : 0; sat[(y + 1) * (W + 1) + x + 1] = S(x + 1, y) + row; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (node[i] !== 2) continue;
      const x0 = Math.max(0, x - 3), y0 = Math.max(0, y - 3), x1 = Math.min(W, x + 4), y1 = Math.min(H, y + 4);
      node[i] = S(x1, y1) - S(x0, y1) - S(x1, y0) + S(x0, y0) >= G ? 1 : 0; } }
  const spawn = SPAWNS.filter(s => !s.herd).map(s => [s.x, s.y]);   /* the tamers' herds (src/wilds.js wildsHerds) take no ground from houses */ for (const c of ECOS.camps.values()) spawn.push([c.x, c.y]);
  const site = []; for (const s of SHRINES) site.push([s.x, s.y]); for (const o of STAIRS) site.push([o.x, o.y]); for (const s of STATIONS) site.push([s.x, s.y]);
  if (typeof FRONT !== 'undefined') for (const s of FRONT.sites) { if (s.k === 'camp') spawn.push([s.x, s.y]); else site.push([s.x, s.y]); }
  for (const p of onEconomySource().posts) site.push([p.x, p.y]);
  if (typeof CEMETERIES !== 'undefined') for (const c of CEMETERIES) { const b = c.box; for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) site.push([x, y]); }
  if (typeof BW !== 'undefined') { for (const f of BW.forts) for (let y = f.y0 - 4; y <= f.y1 + 4; y++) for (let x = f.x0 - 4; x <= f.x1 + 4; x++) site.push([x, y]); for (const p of BW.pedestals) site.push([Math.floor(p.x), Math.floor(p.y)]); }   // BW-02: no house in or against a stronghold, nor on a town's standard
  const starter = typeof wildsStarterGates === 'function' ? wildsStarterGates().map(g => ({ x: g[0], y: g[1], r: WILDS_STARTER.safe })) : [];
  const mask = HS.maskFrom({ W, H, base, town, starter, near: { road, spawn, node, site } });
  const count = {}; for (let i = 0; i < N; i++) { const k = HS.reasonName(mask[i]); count[k] = (count[k] || 0) + 1; }
  /* how many corners would take the smallest cottage, door south (its 5 × 6 and the margin all open), counted with a summed table */
  const fw = 5 + 2 * HS.MARGIN, fd = 6 + 2 * HS.MARGIN, sat = new Int32Array((W + 1) * (H + 1)); let spots = 0;
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += mask[y * W + x] ? 1 : 0; sat[(y + 1) * (W + 1) + x + 1] = sat[y * (W + 1) + x + 1] + row; } }
  for (let y = 0; y + fd <= H; y++) for (let x = 0; x + fw <= W; x++) if (sat[(y + fd) * (W + 1) + x + fw] - sat[y * (W + 1) + x + fw] - sat[(y + fd) * (W + 1) + x] + sat[y * (W + 1) + x] === 0) spots++;
  let b64 = ''; for (let i = 0; i < mask.length; i += 0x8000) b64 += String.fromCharCode.apply(null, mask.subarray(i, i + 0x8000));
  return { W, H, mask: btoa(b64), count, spots };
}
/* MP-05-10: the optional quests online, as data for the server (server/src/world/quests.ts holds what each step counts, keyed by
   quest and step): Abeerdoom's skill tutorials (game.js GQD entries with a town: Greta Delve's First Iron, Hale's A Blade for the
   Watch and The Cemetery Gate, Tobias Ironhand's An Edge for Hammer & Mail) and, since MP-05-10b, the Quay's guild quests (Dena's
   A Vein by the Water, Mara's Holdfast; their givers keep 'quest' posts), with the Quay's marked faces (QUAY_ROCKS, where Dena lends a
   pick) and Mara's anvil (QUAY_ANVIL, where she lends tongs). Also: what the steps need to know about the world (the King's Mine face, game.js abMineAt; the
   Abeerdoom anvils, the ED1 step's e.town / e.stn), the practice creatures (TUT_PRACTICE at TUT_SPOT), the melee families Hale
   drills (TUT_MELEE) and the one top-up of practice iron (GQ_MORE). */
function onQuestSource() {
  const r2 = v => Math.round(v * 100) / 100, ids = Object.keys(GQD).filter(id => GQD[id].town || GUILDS.some(G => G.k === GQD[id].guild && !G.town && !G.later)).sort();
  const quests = ids.map(id => { const d = GQD[id];
    return { id, n: d.n, ...(d.auto ? { auto: true } : {}), npc: d.npc, town: d.town || null, giver: d.giver || null, skill: d.skill, min: d.min, after: d.after || null, season: d.season || null, not: (d.not || []).slice(),
      grant: (d.grant || []).map(g => Object.assign({ id: g.id, qty: g.qty || 1 }, g.starter ? { starter: true } : {}, g.ifNone ? { ifNone: true } : {}, g.worn ? { worn: g.worn } : {})),
      reward: { gold: d.reward.gold || 0, items: (d.reward.items || []).map(i => Object.assign({ id: i.id, qty: i.qty || 1 }, i.starter ? { starter: true } : {})) },
      ...(d.ends ? { ends: Object.fromEntries(Object.entries(d.ends).map(([k, E]) => [k, { npc: E.npc || null, town: E.town || null, giver: E.giver || null, reward: { gold: E.reward.gold || 0, items: (E.reward.items || []).map(i => ({ id: i.id, qty: i.qty || 1 })) } }])) } : {}),
      steps: d.steps.map(s => s.need ? { need: s.need } : s.deliver ? { deliver: Object.assign({}, s.deliver) } : s.have ? { have: true } : { show: true }) }; });
  const Mi = typeof AB_PLAN !== 'undefined' && AB.mine ? AB_PLAN.mine.rect : null; let mine = null;
  if (Mi) { const M8 = AB.mine; let b = ''; for (let i = 0; i < M8.length; i++) b += String.fromCharCode(M8[i] ? 1 : 0); mine = { rect: Mi.slice(), mask: btoa(b) }; }   // 1: a King's Mine tile (mountain face or floor)
  const anvils = STATIONS.filter(t => t.k === 'anvil' && t.town === 'abeerdoom').map(t => [t.x, t.y]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const practice = Object.keys(TUT_PRACTICE).sort().map(k => { const c = TUT_PRACTICE[k], at = TUT_SPOT[k]();
    return { key: k, q: c.q, step: c.step, type: c.type, n: c.n, name: c.name, hp: c.hp, soft: c.soft.slice(), near: c.near, every: c.every, x: r2(at.x), y: r2(at.y), ...(c.bold ? { bold: true } : {}), ...(c.ease ? { ease: true } : {}), ...(c.loot ? { loot: c.loot.map(l => Object.assign({}, l)) } : {}) }; });
  const qa = QUAY_ANVIL(), quay = { faces: QUAY_ROCKS.map(([x, y]) => [x, y]), anvil: qa ? [qa.x, qa.y] : null, pick: ['M1', 'S1'], tongs: ['S1'] };   // game.js pickLoan / tongsLoan
  /* MP-05-10c: A Light for the Quay (game.js beacon errand, Q().beacon) as quest LQ1 at Quaywarden Brann: a dry wick on Accept,
     the wreck crab at the beacon (a practice creature of this character's at QUEST_CRAB), the beacon lit with the wick, then
     BEACON_REWARD; a lost wick is replaced as often as asked (qwick) */
  const cr = MON.wreckcrab, r = Object.keys(BEACON_REWARD).filter(k => k !== 'gold');
  quests.push({ id: 'LQ1', n: 'A Light for the Quay', npc: 'quaywarden', town: null, giver: null, skill: null, min: 0, after: null, grant: [{ id: 'wick', qty: 1 }],
    reward: { gold: BEACON_REWARD.gold || 0, items: r.map(k => ({ id: k, qty: BEACON_REWARD[k] })) }, steps: [{ need: 1 }, { need: 1 }] });
  practice.push({ key: 'crab', q: 'LQ1', step: 0, type: 'wreckcrab', n: 1, name: cr.n, hp: cr.hp, soft: cr.dmg.slice(), near: 30, every: 10, x: r2(QUEST_CRAB.x), y: r2(QUEST_CRAB.y) });
  const more = JSON.parse(JSON.stringify(GQ_MORE)); more.LQ1 = [{ id: 'wick', qty: 1 }];
  const beacon = { x: LM.beacon.x + .5, y: LM.beacon.y + .5, r: 2.4 };   // game.js nearBeacon
  return { quests, mine, anvils, practice, melee: TUT_MELEE.slice(), more, quay, beacon };
}
/* MP-05-10: one spawner for each practice drill that never fills by itself (max 0, like a summoned kind's): the server raises the
   drill's creatures beside the one character on that step (they are never saved), at the drill's spot */
function onPracticeSpawners() { return Object.keys(TUT_PRACTICE).sort().map(k => { const c = TUT_PRACTICE[k], at = TUT_SPOT[k](); return MON[c.type] ? { key: `tut:${k}`, type: c.type, x: +at.x.toFixed(3), y: +at.y.toFixed(3), r: 1, max: 0 } : null; }).filter(Boolean)
  .concat(MON.wreckcrab ? [{ key: 'tut:crab', type: 'wreckcrab', x: +QUEST_CRAB.x.toFixed(3), y: +QUEST_CRAB.y.toFixed(3), r: 1, max: 0 }] : []); }   // MP-05-10c: the beacon's wreck crab
/* MP-05-09g: Wyrmhold's blood channels (src/wyrmhold.js WHS.channels) as [x0, y0, x1, y1], where a wader is slowed (shared/movement.js) */
/* UOR-1e: boats, ferries and the public moongates online (docs/server/VOYAGES.md). The routes (ANN.routes: id, kind 'ferry' | 'boat',
   ends a and b with the place's name), and every public moongate (ANN.gates) with the point where a traveller steps out (anniabreen.js
   annArrival, worked out here on the game's own ground with every door open, as the rest of the export is) */
function onVoyageSource() {
  const r = v => Math.round(v * 1000) / 1000, end = q => ({ x: r(q.x), y: r(q.y), n: q.n });
  const routes = ANN.routes.map(t => ({ id: t.id, kind: t.kind, a: end(t.a), b: end(t.b) }));
  const gates = ANN.gates.map(g => { const l = annArrival(g); return { id: g.id, n: g.n, x: r(g.x), y: r(g.y), land: [r(l.x), r(l.y)] }; });
  return { routes, gates };
}
/* D-05 (the logout rule, owner 2026-12-06: as in the old days): the inns, where a character who logs out out of combat leaves the
   world at once (server/src/world/logout.ts). Every inn of the towns (a kit building whose role ends in _inn, src/abeerdoom.js,
   src/mynoc.js, src/anniabreen.js), its wing (an L shape's second block) and an inn's floor upstairs (src/storeys.js kind 'inn'),
   each as [x0, y0, x1, y1, name]: the inside of its walls. */
function onInnSource() {
  const out = [], name = B => (B.role || '').replace(/_inn$/, '');
  for (const B of KBUILD) if (/_inn$/.test(B.role || '')) for (const b of [B].concat(B.wings || [])) out.push([b.x, b.y, b.x + b.w, b.y + b.h, name(B)]);
  for (const st of STOREYS) if (st.kind === 'inn') out.push([st.px0, st.py0, st.px1, st.py1, name(st.host)]);
  return out;
}
/* MP-04-03 (the PvP law, part 2): the town watch online. Every guard who fights offline (src/npcfight.js NPC_FIGHT.guard, a life with
   prof 'guard', Hale the caravan guard aside: his ground travels with the cart) stands at the post where the game puts him: [x, y, town,
   name]. Each guarded town's jurisdiction as the game's lawRegion / npcInJurisdiction reads it: a circle of NPC_JURISDICTION round the
   town's centre, or Abeerdoom's walled box (ablJur: AB_PLAN.box and 6 m beyond its gates) without the cemetery's tiles ('abgrave'). */
function onWatchSource() {
  const r = v => Math.round(v * 100) / 100, posts = [], jur = {};
  /* 2026-12-27: a wall or a lamp put down after a guard left his post inside it, and online he could never take a step toward anyone:
     a post is the nearest spot that can be stood on */
  const free = (x, y) => canStand({ kind: 'player' }, x, y);
  const clearOf = p => { if (free(p.x, p.y)) return p; for (let q = .25; q <= 3; q += .25) for (let k = 0; k < 16; k++) { const x = r(p.x + Math.cos(k / 8 * Math.PI) * q), y = r(p.y + Math.sin(k / 8 * Math.PI) * q); if (free(x, y)) return { x, y }; } return p; };
  for (const e of LIFE.npcs) { const L = e.life; if (!L || L.prof !== 'guard' || L.escort || !e.npcFight || !e.npcFight.fights) continue;
    const p = clearOf(L.post || e); posts.push([r(p.x), r(p.y), L.town, String(e.name)]); }
  for (const t of new Set(posts.map(p => p[2]))) { const G = lifeTownGeo(t);
    if (G.jur === ablJur) jur[t] = { box: AB_PLAN.box.slice(), k: 6, holes: [AB_PLAN.grave.slice()] };   // a hole holds whole tiles (abIn on the tile)
    else jur[t] = { c: [r(G.center.x), r(G.center.y)], r: NPC_JURISDICTION }; }
  /* 2026-12-27: the shift guards' round stops on the very spots where the standing guards have their posts, and one stood inside the other a
     good part of the day: a standing guard keeps a step aside, on the free side farthest from the round */
  const sh = onShiftSource(posts), walkers = new Set((sh.shifts || []).map(q => q.i)), legs = (sh.sites || []).flatMap(q => q.legs), stops = (sh.sites || []).flatMap(q => q.route);
  const off = (x, y) => { let m = 1e9; for (const l of legs) for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], bx = l[i][0] - ax, by = l[i][1] - ay, k = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1))); m = Math.min(m, Math.hypot(ax + bx * k - x, ay + by * k - y)); } return m; };
  posts.forEach((p, i) => { if (walkers.has(i) || !stops.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < .6)) return; let best = null, bd = .3;
    for (let k = 0; k < 16; k++) { const x = r(p[0] + Math.cos(k / 8 * Math.PI) * .95), y = r(p[1] + Math.sin(k / 8 * Math.PI) * .95); if (!free(x, y) || !free((x + p[0]) / 2, (y + p[1]) / 2)) continue; const d = off(x, y); if (d > bd + .01) { bd = d; best = [x, y]; } }
    if (best) { p[0] = best[0]; p[1] = best[1]; } });
  return Object.assign({ posts, jur, sight: NPC_GUARD_SIGHT, call: NPC_CALL_RANGE, wide: NPC_CALL_WIDE, witness: LAW_WITNESS }, sh);
}
/* MP-04-03c: Abeerdoom's shift guards (src/abeerdoom-life.js ABL_SITES, ablGuardThink) for the server. Each patrol site once: its name
   and route (the anchors, the first is the post where the shift changes) and every leg of the round, route[j] → route[j + 1], as a
   walk the game's own navigator finds (SIM.findPath over navPass / navCanStep with doors open, smoothed by SIM.smoothPath, tile
   centres; the first and last points the exact ends). Each of the eight guards: the index of his post row in `posts` (they stand in
   LIFE.npcs order), his site, day (0) or night (1) shift, his seeded offset, the route point he starts from on a resume (wp), his
   pause at a route point beyond the base (id % 5 × 1.5 s), his rest spot in the barracks or the Watch House (ablRestSpot, worked out
   with nobody's goal set, put back afterwards) and the walks from it to the post and back. `day`: when each shift takes the post. */
function onShiftSource(posts) {
  if (typeof ABL === 'undefined' || !ABL.guards.length) return {};
  /* the walk is searched on the ground the server walks (canStand, as shared/collision.js: every sampled point of every leg is
     standable with the doors open), not on the navigator's tile view, whose tile centres may sit in a tree's trunk or a lamp post
     that the game's walker slides round */
  const r = v => Math.round(v * 100) / 100, ok = (x, y) => canStand({ kind: 'player' }, x, y), seen = new Map();
  const pass = (x, y) => { const k = y * W + x; let v = seen.get(k); if (v === undefined) seen.set(k, v = x >= 0 && y >= 0 && x < W && y < H && ok(x + .5, y + .5)); return v; };
  const free = (ax, ay, bx, by) => { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 6)); for (let i = 0; i <= n; i++) if (!ok(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; return true; };
  const step = (x, y, nx, ny) => free(x + .5, y + .5, nx + .5, ny + .5), clear = (ax, ay, bx, by) => free(ax + .5, ay + .5, bx + .5, by + .5);
  /* a point one can stand on at or next to p (an anchor may sit on a post's bollard) */
  const stand = p => { if (ok(p.x, p.y)) return p; for (let rr = .25; rr <= 2; rr += .25) for (let k = 0; k < 16; k++) { const x = p.x + Math.cos(k / 8 * Math.PI) * rr, y = p.y + Math.sin(k / 8 * Math.PI) * rr; if (ok(x, y)) return { x, y }; } return p; };
  /* the tile one can stand on and walk to straight from p */
  const tile = p => { const fx = Math.floor(p.x), fy = Math.floor(p.y); if (pass(fx, fy) && free(p.x, p.y, fx + .5, fy + .5)) return [fx, fy];
    for (let k = 1; k <= 3; k++) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === k && pass(fx + dx, fy + dy) && free(p.x, p.y, fx + dx + .5, fy + dy + .5)) return [fx + dx, fy + dy];
    return [fx, fy]; };
  const walk = (a, b) => {
    a = stand(a); b = stand(b); if (free(a.x, a.y, b.x, b.y)) return [[r(a.x), r(a.y)], [r(b.x), r(b.y)]];
    const s0 = tile(a), g0 = tile(b), pad = 130;
    const s = SIM.findPath({ sx: s0[0], sy: s0[1], gx: g0[0], gy: g0[1], passable: pass, canStep: step, cost: navCost, minCost: .7, maxNodes: 400000, goalR: .5,
      bounds: [Math.max(0, Math.min(s0[0], g0[0]) - pad), Math.max(0, Math.min(s0[1], g0[1]) - pad), Math.min(W - 1, Math.max(s0[0], g0[0]) + pad), Math.min(H - 1, Math.max(s0[1], g0[1]) + pad)] });
    if (s.status !== 'found') return null;
    const tiles = SIM.smoothPath(s.path, clear), pts = [[r(a.x), r(a.y)]];
    for (const t of tiles) { const q = [t[0] + .5, t[1] + .5], l = pts[pts.length - 1]; if (q[0] !== l[0] || q[1] !== l[1]) pts.push(q); }
    if (!free(pts[pts.length - 1][0], pts[pts.length - 1][1], b.x, b.y)) return null;
    const e = [r(b.x), r(b.y)], z = pts[pts.length - 1]; if (z[0] === e[0] && z[1] === e[1]) pts.pop(); pts.push(e); return pts.length > 1 ? pts : [e, e];
  };
  const sites = [], shifts = [], goals = LIFE.npcs.map(o => [o, o.life && o.life.goal]);
  try {
    for (const o of LIFE.npcs) if (o.life) o.life.goal = null;
    for (const S of ABL_SITES) {
      const route = S.route.map(k => stand(ablAnchor(k))), legs = route.map((p, j) => walk(p, route[(j + 1) % route.length]));
      if (legs.some(l => !l)) continue;
      sites.push({ id: S.id, n: S.n, route: route.map(p => [r(p.x), r(p.y)]), legs });
    }
    for (const e of ABL.guards) {
      const L = e.life, si = sites.findIndex(s => s.id === L.site.id); if (si < 0) continue;
      const i = posts.findIndex(p => p[3] === String(e.name) && p[2] === 'abeerdoom'); if (i < 0) continue;
      const post = stand(ablAnchor(L.site.post)), rest = stand(ablRestSpot(e)), out = walk(rest, post), back = walk(post, rest); if (!out || !back) continue;
      shifts.push({ i, site: si, k: L.shift, off: Math.round(L.off * 1e4) / 1e4, wp: e.id % L.site.route.length, pause: (e.id % 5) * 1.5, rest: [r(rest.x), r(rest.y)], out, back });
    }
  } finally { for (const [o, g] of goals) if (o.life) o.life.goal = g; }
  return { day: ABL_DAY.slice(), sites, shifts };
}
function onWadeSource() { const r = v => Math.round(v * 100) / 100; return typeof WHS !== 'undefined' ? WHS.channels.map(c => [r(c.x0), r(c.y0), r(c.x1), r(c.y1)]) : []; }
/* MP-05-09d: the dungeons' fixtures as the world makes them, in one list the server and this page index alike: Gilt Maw's hoard
   piles, Sorrowstone's tombs and mourning shrines, Wyrmhold's captives' cages and offering bowls ([kind, x, y, zone]); what each
   level's fixtures pay and wake (GM_LEVEL, SR_LEVEL, WH_LEVEL), and the grave goods and the captives' thanks */
function onFixtureObjs() {
  const out = [], add = (kind, list) => { for (const o of list || []) out.push([kind, o]); };
  if (typeof GMW !== 'undefined') add('hoard', GMW.hoards);
  if (typeof SRS !== 'undefined') { add('tomb', SRS.tombs); add('shrine', SRS.shrines); }
  if (typeof WHS !== 'undefined') { add('cage', WHS.captives); add('bowl', WHS.bowls); }
  return out;
}
const onFxPt = v => +(+v).toFixed(3);
function onFixtureSource() {
  const list = onFixtureObjs().map(([k, o]) => [k, onFxPt(o.x), onFxPt(o.y), o.zone]), levels = {};
  if (typeof GM_LEVEL !== 'undefined') for (const z of Object.keys(GM_LEVEL)) levels[z] = { gold: GM_LEVEL[z].gold, wake: GM_LEVEL[z].wake };
  if (typeof SR_LEVEL !== 'undefined') for (const z of Object.keys(SR_LEVEL)) levels[z] = { gold: SR_LEVEL[z].gold, wake: SR_LEVEL[z].wake };
  if (typeof WH_LEVEL !== 'undefined') for (const z of Object.keys(WH_LEVEL)) levels[z] = { gold: WH_LEVEL[z].gold, alarm: WH_LEVEL[z].alarm };
  return { list, levels, goods: typeof SR_GOODS !== 'undefined' ? SR_GOODS : [], rare: typeof SR_RARE !== 'undefined' ? SR_RARE.filter(([id]) => SF.ITEMS[id]) : [],
    thanks: typeof WH_THANKS !== 'undefined' ? WH_THANKS.filter(([id]) => SF.ITEMS[id]) : [] };
}
/* the creatures a fixture can call (one spawner each that never fills by itself, like a mimic's): what wakes in a hoard or a tomb,
   a tomb's mourning wraith, the Tithe that answers a cage, the bound daemon that collects a bowl */
function onFixtureSpawners() {
  const src = onFixtureSource(), out = [];
  for (const [k, x, y, z] of src.list) {
    const L = src.levels[z] || {}, types = k === 'hoard' ? [L.wake] : k === 'tomb' ? [L.wake, 'pale_wraith'] : k === 'cage' ? [L.alarm && L.alarm[0]] : k === 'bowl' ? ['bound_daemon'] : [];
    for (const t of types) if (t && MON[t]) out.push({ key: `fx:${x},${y}:${t}`, type: t, x, y, r: 1, max: 0 });
  }
  return out;
}
/* MP-05-09e: what the dungeons' summoners call online (src/giltmaw.js gmTick, src/sorrowstone.js srTick, src/wyrmhold.js whTick):
   where the Lich's grave knights rise (SRS.raised.at, two to a stage), the Archdaemon's altar and the pools its flood wells up in
   (WHS.altar, WHS.pools). The rules themselves (life thresholds, how many, how long they stay) are in server/src/world/summons.ts. */
function onSummonSource() {
  const pt = o => [onFxPt(o.x), onFxPt(o.y)];
  return { risen: typeof SRS !== 'undefined' && SRS.raised && SRS.raised.at ? SRS.raised.at.map(([x, y]) => [onFxPt(x), onFxPt(y)]) : [],
    altar: typeof WHS !== 'undefined' && WHS.altar ? pt(WHS.altar) : null, pools: typeof WHS !== 'undefined' ? WHS.pools.map(pt) : [] };
}
/* one spawner for each kind of called creature that never fills by itself (max 0, like a fixture's): the Gilded Wyrm's brood, the
   Lich's risen knights and the bound daemons the Tithe-priests and the Archdaemon call; it stands at the first summoner's post */
const ON_SUMMONED = { false_king: 'kings_reflection', gilded_wyrm: 'wyrm_brood', sorrow_lich: 'risen_knight', archdaemon: 'bound_daemon', tithe_priest: 'bound_daemon', tithe_high_priest: 'bound_daemon' };
function onSummonSpawners() {
  const out = [], seen = new Set();
  for (const s of SPAWNS) { const t = ON_SUMMONED[s.type]; if (!t || seen.has(t) || !MON[t] || s.quest) continue; seen.add(t); out.push({ key: `sm:${t}`, type: t, x: +s.x.toFixed(3), y: +s.y.toFixed(3), r: 1, max: 0 }); }
  return out;
}
/* Living World part 2 (src/roadlife.js, shared/roadlife.js): what the server needs to run the bards, the criers and the encounters as
   offline. The bards' venues and the roads between them are the game's own (rlPlan, searched to the end here); the criers' posts;
   each town's name, market and shrine (where the pilgrims and the pedlar walk); the encounter grid (rlGrid). Same build, same answers. */
function onRoadlifeSource() {
  if (typeof RLG === 'undefined') return null;
  const { plan } = rlPlan(true), r2 = v => Math.round(v * 100) / 100, towns = {};
  for (const t of RL_TOWNS) { const sh = SHRINES.find(s => s.id === t); if (!sh) continue; const G = lifeTownGeo(t), c = rlCrierSpot(t);
    towns[t] = { n: rlTownName(t), market: [r2(G.market.x), r2(G.market.y)], shrine: [r2(sh.x + .5), r2(sh.y + 2.5)], crier: c }; }
  const wild = (typeof wildsTowns === 'function' ? wildsTowns() : SHRINES).map(s => [s.id, r2(s.x), r2(s.y)]);
  return { version: RL.VERSION, venues: plan.venues, roads: plan.roads, towns, wild, grid: rlGrid() };
}
/* Living World part 2: one spawner of each kind an encounter can bring (enc:<type>, never filling by itself, max 0), standing at the first
   post of that kind; the server places each one where the encounter comes in */
function onEncounterSpawners() {
  const out = []; for (const t of RL.encTypes()) { if (!MON[t]) continue; const s = SPAWNS.find(o => o.type === t && !o.quest) || SPAWNS[0]; out.push({ key: `enc:${t}`, type: t, x: +s.x.toFixed(3), y: +s.y.toFixed(3), r: 1, max: 0 }); }
  return out;
}
/* SBX-10: one spawner for each kind a blood altar calls (alt:<type>, its stages' creatures and its boss; never filling by itself, max 0),
   standing at the first altar that calls it; the server places each one on the altar's ring (server/src/world/altars.ts) */
function onAltarSpawners() {
  const out = [], seen = new Set();
  for (const s of SF_ALTARS.SITES) for (const t of s.stages.map(g => g[0]).concat([s.boss])) { if (seen.has(t) || !MON[t]) continue; seen.add(t); out.push({ key: `alt:${t}`, type: t, x: s.x, y: s.y, r: 1, max: 0 }); }
  return out;
}
/* MP-05-09f: the guardians a dug treasure chest raises (SK.TMAP_GUARDS): one spawner of each kind that never fills by itself (max 0,
   like a summoned kind's), standing at the first post of that kind; the server places each guardian beside its chest */
function onTreasureSpawners() {
  const out = [], seen = new Set();
  for (const t of [].concat(...SF.SK.TMAP_GUARDS.filter(Boolean), SF_DEEPSEA.GUARDS)) {   // UOR-6d: the deep sea's serpent too
    if (seen.has(t) || !MON[t]) continue; seen.add(t); const s = SPAWNS.find(o => o.type === t && !o.quest); if (s) out.push({ key: `tm:${t}`, type: t, x: +s.x.toFixed(3), y: +s.y.toFixed(3), r: 1, max: 0 }); }
  return out;
}
/* the creature population for the server (Server Creatures v1), exported by tools/export-world.py: the species' movement and
   temperament (MON + the ecosystem profiles, src/ecology.js), every spawner the offline game builds (Anniabreen, the stretch,
   frontier camps, the ecosystem's habitat regions, and since MP-05-09 the six dungeons' levels with their bosses: the LEVELS
   pockets are reached by the stairs online, MP-05-01) except quest spawners and the posts the starter grounds emptied (their creatures moved further out), and a per-tile ground mask (one byte per tile): bit 1 protected ground (creatures never step on it, game.js canStand),
   bit 2 no spawning (ecology.js ecoSpot: blocking tiles, water, bridges, stairs, shallows, camp zones). */
function onPopulationSource() {
  ecoSpecies(); ecoSpawnKeys();
  const SPEC_MON = ['n', 'size', 'hp', 'speed', 'aggro', 'leash', 'reach', 'atk', 'def', 'dmg', 'tele', 'rec', 'armor', 'ar', 'str', 'dex', 'diff', 'ward', 'wardEvery', 'ranged', 'ranged2', 'poison', 'bleed', 'keep', 'aoe', 'loot', 'purse', 'rare', 'kit', 'magic', 'resist', 'int', 'skin', 'hideChance', 'hide'], SPEC_ECO = ['f', 'hours', 'temper', 'hear', 'terr', 'pur', 'flight', 'social', 'grp', 'resp', 'cour', 'nv', 'night', 'flee', 'agg', 'prey', 'sated', 'call', 'sortie'];   // agg … sortie: MP-04-04b
  const spawners = [], types = new Set();
  for (const s of SPAWNS) {
    if (s.quest || !MON[s.type] || ((s.starterMoved || s.ringMoved || s.bandMoved) && !s.max && !s.nightMax)) continue;   // a post the starter grounds or the spread pass emptied (src/wilds.js) spawns nothing
    const o = { key: s.key, type: s.type, x: +s.x.toFixed(3), y: +s.y.toFixed(3), r: s.r, max: s.max };
    if (s.nightMax) o.nightMax = s.nightMax; if (s.pack > 1) o.pack = s.pack; if (s.region) o.region = s.region; if (s.camp) o.camp = s.camp.id; if (s.boss) o.boss = true; if (s.delay) o.delay = s.delay; if (s.herd) o.herd = true;
    spawners.push(o); types.add(s.type);
  }
  /* MP-05-09b: each mimic chest wakes as one mimic (src/liarskeep.js lkSpring): a spawner that never fills by itself (max 0), so a
     sprung mimic has its species and a place in the saved population */
  if (typeof LK !== 'undefined' && MON.mimic) for (const M of LK.mimics) { spawners.push({ key: `mimic:${M.c.x},${M.c.y}`, type: 'mimic', x: M.c.x + .5, y: M.c.y + .5, r: 1, max: 0 }); types.add('mimic'); }
  for (const o of onFixtureSpawners()) { spawners.push(o); types.add(o.type); }   // MP-05-09d
  for (const o of onSummonSpawners()) { spawners.push(o); types.add(o.type); }   // MP-05-09e
  for (const o of onTreasureSpawners()) { spawners.push(o); types.add(o.type); }   // MP-05-09f
  for (const o of onEncounterSpawners()) { spawners.push(o); types.add(o.type); }   // Living World part 2: the encounters' beasts and brigands
  for (const o of onAltarSpawners()) { spawners.push(o); types.add(o.type); }   // SBX-10: the blood altars' creatures and bosses
  for (const o of onPracticeSpawners()) { spawners.push(o); types.add(o.type); }   // MP-05-10
  for (const t in SF.SK.PACK_BEASTS) if (MON[t]) types.add(t);   // UOR-5b: pack animals are sold, never spawned (species only)
  const species = {};
  for (const t of [...types].sort()) {
    const d = MON[t], pr = ecoP(t), o = {};
    for (const k of SPEC_MON) if (d[k] !== undefined) o[k] = d[k];
    for (const k of SPEC_ECO) if (pr[k] !== undefined) o[k] = pr[k];
    if (d.boss) o.boss = true; if (SPECIES_CLASS[t] === 'animal') o.cls = 'animal';   // MP-05-02b: the skinning knife's beast bonus online
    species[t] = o;
  }
  const noSpawn = new Set([T.WA, T.BR, T.SD, T.SU, T.SH]), mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = map[i]; let v = PROT[i] === 1 ? 1 : 0;
    if (BLK[t] || noSpawn.has(t) || zoneAt(x, y) === 'camp') v |= 2;
    mask[i] = v;
  }
  let b64 = ''; for (let i = 0; i < mask.length; i += 0x8000) b64 += String.fromCharCode.apply(null, mask.subarray(i, i + 0x8000));
  const sightBlock = []; for (let t = 0; t < LOSB.length; t++) if (LOSB[t]) sightBlock.push(t);   // tiles that block a creature's line of sight (game.js los)
  /* MP-04-04a: the camps (src/ecology.js ecoGenerate, SIM.newCamp): each one's strength (cap: members when full), how long a
     cleared camp stays silent (recover, s) and the pace members return after that (trickle, s), its name and centre */
  const camps = []; for (const c of ECOS.camps.values()) if (spawners.some(o => o.camp === c.id)) camps.push({ id: c.id, name: c.name, x: +c.x.toFixed(3), y: +c.y.toFixed(3), cap: c.cap, recover: c.recover, trickle: c.trickle, kind: c.kind, ...onCampTrips(c) });
  camps.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return { species, spawners, camps, sightBlock, ground: { W, H, mask: btoa(b64) } };   // mask: one byte per tile, row by row
}
/* MP-04-04b: where a camp's members travel (src/ecology.js ecoCampTick, src/patrols.js patPlan). For each kind of road trip its
   species make (orc and lizardman patrols, the Barrows dead's night walk, bandits lying in wait by the road: SIM.ROADTRIP), the
   routes src/patrols.js patRoute would pick, in both directions down the road (the game tosses a coin; the server does too), as
   [[x, y], …]; and the old short sortie down the trail (ecoCampTick) the game falls back on when no road is near. A camp that
   raids instead (src/ambush.js: Brigand's Rest) is marked: it sends no trips. Hunting trips are worked out by the server from the
   prey spawners (SIM.huntGrounds), as the game does. */
function onCampTrips(c) {
  const s = c.site, trips = {}, r3 = v => Math.round(v * 1000) / 1000;
  for (const t of [...new Set(SPAWNS.filter(p => p.camp === c).map(p => p.type))].sort()) {
    const so = ecoP(t).sortie; if (!so || so.kind === 'hunt') continue; const rt = SIM.ROADTRIP[t];
    const kind = so.kind === 'scout' ? (rt && rt.kind === 'lurk' ? 'lurk' : 'scout') : so.kind; if (trips[kind]) continue;
    const routes = [];
    if (kind !== 'scout') for (const dir of [1, -1]) { const r = patRoute(c, kind, rt && rt.along, dir); if (!r) continue; const pts = r.pts.map(p => [r3(p.x), r3(p.y)]); if (!routes.some(o => JSON.stringify(o) === JSON.stringify(pts))) routes.push(pts); }
    let short = null;
    if (kind !== 'haunt' && s && s.join) {   // ecoCampTick: down the trail toward the road, the nearest valid point if the first is not
      let jx = s.join[0] + .5, jy = s.join[1] + .5, dj = Math.hypot(jx - s.x, jy - s.y); if (dj < 1) { jx = s.x + 1; jy = s.y; dj = 1; }
      for (let want = so.kind === 'scout' ? Math.min(dj, 50) : 45; want >= 15 && !short; want -= 5) {
        const k = want / dj, sp = navSnap(Math.floor(s.x + (jx - s.x) * k), Math.floor(s.y + (jy - s.y) * k), 5), gx = sp[0] + .5, gy = sp[1] + .5;
        if (!protAt(gx, gy) && canStand({ kind: 'mon' }, gx, gy)) short = [gx, gy]; } }
    trips[kind] = { routes, short, wait: kind === 'lurk' ? (rt.wait || 60) : so.wait || 12, shortWait: so.wait || 10 };   // patPlan's wait on the road, ecoCampTick's on the short sortie
  }
  return Object.assign({}, Object.keys(trips).length ? { trips } : {}, s && s.raids ? { raids: true } : {});
}
/* ---------- the online world (Server Movement v1) ----------
   "Play" connects, and on the server's welcome the game's own world and renderer start with the server's character. Walking
   is server-authoritative: each 50 ms step the stick or keys become an intent, the client predicts its result with the very
   rules the server uses (shared/movement.js on shared/collision.js) and sends the intents; the server's state messages carry
   the authoritative position and the last intent applied, and the client replays the intents not yet applied on top of it
   (reconciliation). Other players arrive with actor.enter, move with state, leave with actor.leave, and are drawn 120 ms in the
   past between two server positions (interpolation). Nothing else from the offline game runs: no creatures, NPCs, combat,
   gathering, crafting or trading, and no local save.
   Server Economy v1: the bankers and shopkeepers keep their posts (actor.enter kind 'npc'); tapping one beside you opens the
   game's own bank or shop panel with what the server sent (counter), and every button there becomes a counter command. */
const OW_INTERP_MS = 120, OW_INTERP_MAX = 450, OW_MAX_PENDING = 40;
const OW_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'Shift', 'Escape', 'Enter']);   // QA 2026-12-18: Enter (overhead speech) was held back here, so a desktop player online could never talk
const OW_ACTIONS = new Set(['sprint', 'map', 'mapfit', 'mapall', 'mapme', 'mapgoal', 'mapnear', 'mapgo', 'jfold', 'scrclose', 'rotok']);
/* playtest 2026-12-12: buttons whose game handler is either this page's own drawing (tabs, toggles, the item pop-up, the Say button,
   the lesson length) or already speaks to the server itself when online (ships: src/ships.js shipOn*; vendors: src/vendors-ui.js vnSend).
   The click filter below holds every action it does not know, so these never ran online: no ship could be placed, no vendor hired or
   bought from, no book or dye tub opened, and a phone could not speak. A new online-aware button goes here (or into its own set). */
const OW_PAGE_ACTS = new Set(['padl', 'abbars', 'tusq', 'pf', 'speak', 'chatlog', 'ctkind', 'trto', 'skview', 'skgrp', 'bagstyle', 'chardetails', 'csub', 'jtab', 'ipclose', 'ipcmp', 'ipmore', 'kbset', 'kbclear', 'kbreplace', 'qbstart', 'kbcancel', 'kbcat', 'kbsprint', 'kbresetcat', 'kbreset', 'dsread',
  'blessopen', 'dtub', 'bopen', 'bgo', 'dgwear', 'dgoff', 'kopen',   // CRAFT-09: opening a potion keg (the pours and draws are OW_KEG_ACTS)
    // SBX-6: disguise kits (src/disguise-ui.js sends item { op: 'disguise' | 'undisguise' } itself)
    // UOR-1c / UOR-9b: opening a dye tub or a book, turning its pages (the writes are OW_DYEBOOK_ACTS)
  'ship', 'shipbuy', 'shipsell', 'shiptake', 'shipstow',   // UOR-6 step 2
  'vnplace', 'vnbuy', 'vnpick', 'vnstock', 'vnprice', 'vntake', 'vngive', 'vncollect', 'vnrename', 'vndismiss',   // UOR-4a
  'bagtidy', 'ipnodrop', 'optreset', 'statlock',   // tidying the classic bag, keeping an item, putting windows back, and the attribute locks (owHotbarSync sends them)
  'report', 'lock', 'open', 'self', 'pick',   // reporting a murderer (src/law.js), the skill locks (owHotbarSync sends them), a panel opened from another panel, tapping your own bars, choosing between things that overlap
  'dwear', 'deedpage',   // the title worn, and the way to the deeds (src/deeds-ui.js sends deed { op })
  'mcharm',   // UOR-7: a charged wand or charm (castSlot sends cast { op: 'prep', wand })
  'ride', 'dismount',
  'kitopen', 'kitwear', 'kitstore', 'kitclear', 'kitrestock', 'kitstep', 'kitdrop', 'kitadd', 'kitcarry',
  'macopen', 'macgo', 'macrec', 'macstop', 'macdrop', 'macup', 'macdown', 'macdel', 'macclear', 'macadd']);   // gear sets and restocking: src/loadout.js keeps the lists and asks the server itself   // UOR-5c: src/mounts.js sends pet { op: 'ride' | 'dismount' } itself
const OW_HOUSE_ACTS = new Set(['hsuse', 'hsdoor', 'hsname', 'hsdoors', 'hsrekey', 'hslist', 'hsunlist', 'hseject', 'hsstore', 'hsdown', 'hssecure', 'hsrelease', 'hsacc', 'hsput', 'hstake', 'hspay', 'hsprepay', 'hsdemolish', 'hsgive', 'hllook', 'hllookopen', 'hllookback', 'hluse', 'hlundo']);   // hl*: how the house looks (src/houselooks.js)   // MP-08h-06: demolish, give away   // MP-08h-05: the upkeep   // MP-08h-04: the storage window   // src/housing-ui.js: online-only, sent by hsGo / hsSend
/* Options online (MP-05-09): only the settings that stay on this device (Reduced gore among them); saving, the character and keys stay offline */
const OW_OPTIONS = new Set(['optgore', 'optfx', 'optdetail', 'names', 'zoom', 'mute', 'music', 'mirror', 'sprintt', 'optscale', 'opthint', 'optbag', 'optmove', 'optremember', 'optsnow', 'close']);
/* online item UI (Server Items v1): panels and views that only draw are allowed; item changes are sent to the server */
const OW_UI = new Set(['tfmore', 'bag', 'journal', 'skills', 'gear', 'eqwin', 'eqclose', 'eqsel', 'bagfilter', 'bagsort', 'bagclear', 'baginspect', 'close', 'tab', 'page', 'assign', 'setslot', 'gqtrack', 'gqgo', 'gqmoreall', 'gqrechide', 'gqauto', 'skteach', 'skteachstop']);   // gqtrack / gqgo / gqrechide: tracking a quest is this page's own (MP-05-10)   // page, assign, setslot: the hotbar (MP-05-03), kept by the server since MP-05-03b (owHotbarSync)
const OW_ITEM_ACTS = new Set(['equip', 'uneq', 'drop', 'take', 'takeall', 'split', 'mergekind', 'bagmerge', 'useitem', 'bandother', 'slot']);   // useitem / bandother / slot: bandages, potions and food (MP-05-03)
const OW_COUNTER_ACTS = new Set(['depgold', 'dep', 'depeq', 'wd', 'buy', 'sell', 'train', 'gqacc', 'gqclaim', 'gqmore', 'gqsell', 'qaccept', 'qwick', 'qturn', 'notewrite', 'notecash', 'stablein', 'stableout', 'stabledeed', 'stabledeedout', 'packbuy', 'nrepair', 'wotake', 'wofill']);   // wotake / wofill: crafting work orders (SBX-3)   // nrepair: a paid repair at a crafting keeper (gold sinks, SF.NPC_REPAIR)   // packbuy: a pack animal (UOR-5b)   // stablein / stableout: the stable (UOR-5a)   // notewrite / notecash: bank notes (UOR-1a)   // gq*: the quest buttons (MP-05-10)   // the game's bank, shop and lesson buttons (Server Economy v1, Server Trainers v1)
const OW_COUNTER_REACH = 4;   // game.js atCounter; the server allows half a tile more for latency   // Space arms on a creature (or stands down); Escape clears the selection
function owEnter(L, w) {
  if (P) { L.note = 'An offline game is open in this tab. Reload the page to play online.'; return false; }
  genWorld(); const ahead = onWorldReady; onWorldReady = null; if (!ahead) { buildTiles(); buildMini(); } resize();
  if (ahead) for (const d of DOORS) if (!d.open) setDoor(d, true);
  const world = ahead ? ahead.world : SF_COLLISION.makeWorld(onWorldSource()), hash = ahead ? ahead.hash : SF_COLLISION.hash(world);
  SF_COLLISION.setWades(world, w.world.wades);   // MP-05-09g: the blood channels the server slows waders in (none from a server without them)
  if (hash !== w.world.hash) { L.note = 'This copy of the game is out of date for the server (the world differs). Reload the page to update.'; return false; }
  const ch = w.character, you = w.you;
  P = newChar({ name: ch.name, str: ch.stats.str, dex: ch.stats.dex, int: ch.stats.int, skills: {}, look: ch.appearance });
  P.skills = JSON.parse(JSON.stringify(ch.skills)); P.statLocks = Object.assign({}, ch.statLocks); P.look = Object.assign({}, ch.appearance);
  P.equip = emptyEquip(); P.pack = SF.newContainer('pack', 'p1'); P.bank = SF.newContainer('bank', 'p1');
  for (const it of ch.items || []) { const o = Object.assign(SF.newItem(it.itemDef, it.qty), it.props || {}, { sid: it.id }); if (it.container === 'equip' && it.slot) P.equip[it.slot] = o; else if (it.container === 'bank') P.bank.items.push(o); else P.pack.items.push(o); }
  P.hp = ch.vitals.hp; P.mana = ch.vitals.mana; P.stam = you.stam; P.x = you.x; P.y = you.y; P.sect = you.sect || 0; SHIPV.list = SHIPV.list.filter(o => !o.online); SHIPV.bar = ''; shipOnSelf(you.sh);   // UOR-6: aboard after a login at sea
  P.charId = ch.id; P.online = true; P.honour = ch.honour || null; P.created = { v: SF.CREATION.VERSION, template: ch.template, town: ch.startingTown }; P.bound = ch.boundShrine;
  P.cx = { survey: {}, pins: [], track: null, mark: false, doors: {} }; P.cx.deeds = ch.deeds; DEEDUI.facts = null; owQuestState(ch.quests || {}); owTrackAgain(); P.batch = null; owDoors(world, w.doors); OW_HIDDEN.clear(); OW_GROUND.clear(); owTiles(world, w.tiles); owFixtures(w.fixtures); owGates(w.gates); owFields(world, w.fields); if (Array.isArray(ch.hotbar)) P.hotbar = ch.hotbar.slice(0, ONP.HOTBAR_SLOTS || 12).map(owSlotNorm); hotbarFill(P); P.kit = SF_LOADOUT.clean(SF, ch.kit);   // MP-05-03b: the server's hotbar, all twelve (controls stage 1: the page kept only nine, and the next sync cut the server's tail)
  WS = SIM.create({ clock: () => GT, onError: e => console.error(e) }); simAdopt(P);
  if (typeof hwServer === 'function') hwServer(w.hearthwake || null);   // Hearthwake: the realm's mode (the server decides; src/hearthwake.js)
  wbReset();   // the warband (src/warband.js)
  wildCampReset();   // random camps (src/wildcamps.js)
  roadReset();   // what a robbery left on the road (src/roadscene.js)
  owGmDecor(w.gmdecor || null);   // SBX-8: a Game Master event's props in this realm
  if (w.clock && Number.isFinite(w.clock.hour)) { WS.clock.setDayMinutes(GT, w.clock.dayMinutes || SIM.CLOCK.dayMinutes); WS.clock.setHour(GT, w.clock.hour); }   // the server's time of day (Server Creatures v1)
  if (w.weather && typeof wxSync === 'function') wxSync(w.weather.now);   // UOR-9a: the realm's weather follows the server's wall clock (src/weather.js)
  ecoSpecies();   // the wildlife species the server may send (deer, hare, bear) have their art data
  ents.unshift(P); P.sw = SF.newSwing(); P.movedAt = -99; P.drawn = false;
  P.hp = you.hp ?? P.hp; P.ghost = !!you.ghost; P.armed = false; owGhSelf(you);
  P.mount = typeof you.rd === 'string' && MON[you.rd] ? { type: you.rd, ...(SF_RAREHUES.ok(you.rd, you.rh) ? { hue: you.rh } : {}), ...(SF_RAREHUES.coatOk(you.rc) ? { coat: you.rc } : {}) } : null; if (typeof rideHud === 'function') rideHud();   // UOR-5c: in the saddle since the last session
  ONW = { L, givers: Array.isArray(w.givers) ? w.givers : [], teachers: Array.isArray(w.teachers) ? w.teachers : [], ignores: owIgnoreList(ch.ignores), nid: you.nid, combat: !!(w.authoritative && w.authoritative.combat), items: !!(w.authoritative && w.authoritative.items), economy: !!(w.authoritative && w.authoritative.economy), magic: !!(w.authoritative && w.authoritative.magic), gather: !!(w.authoritative && w.authoritative.gathering), craft: !!(w.authoritative && w.authoritative.crafting), chests: !!(w.authoritative && w.authoritative.chests), pets: !!(w.authoritative && w.authoritative.pets), stealth: !!(w.authoritative && w.authoritative.stealth), lore: !!(w.authoritative && w.authoritative.lore), track: !!(w.authoritative && w.authoritative.track), locks: !!(w.authoritative && w.authoritative.locks), bard: !!(w.authoritative && w.authoritative.bard), theft: !!(w.authoritative && w.authoritative.theft), trading: !!(w.authoritative && w.authoritative.trade), voyages: !!(w.authoritative && w.authoritative.voyages), partyOn: !!(w.authoritative && w.authoritative.party), guildOn: !!(w.authoritative && w.authoritative.guild), bannerOn: !!(w.authoritative && w.authoritative.banner), boardOn: !!(w.authoritative && w.authoritative.board), guild: null, ginv: null, gdir: null, party: null, pinv: null, pstat: new Map(), trade: null, counter: null, uidOf: new Map(), charId: ch.id, world, ctx: Object.assign(SF_MOVEMENT.ctxFor(SF, P), { ghost: !!you.ghost }), ps: { x: you.x, y: you.y, stam: you.stam, sect: you.sect || 0, t: you.t || 0, lastDrain: you.ld ?? -99, sc: you.sc || 0, sl: you.sl || 0 }, seq: 0, pending: [], batch: [], wasMoving: false,
    remotes: new Map(), hbTick: 0, hbSent: '', corrections: 0, lastErr: 0, acked: you.ack, notice: w.notice, viewRadius: w.world.viewRadius };
  ONW.skSent = owSkillLocks();
  ONW.kit = !!(w.authoritative && w.authoritative.kit); ONW.kitSent = JSON.stringify(kitWire());   // gear sets and restocking (src/loadout.js); false on a server without them
  ONW.hbSent = JSON.stringify(owHotbarSlots());   // MP-05-03b: what the server holds now
  hsSetAll(w.houses);   // MP-08h-02: the realm's houses, built from the town kit (src/housing-ui.js)
  SF_ART.cover(artMine);
  $('#cc').hidden = true; document.body.classList.add('online'); owBar(); STEPPER.reset(); try { SFXA.inWorld(); } catch (e) { }
  owWelcome(ch);
  if (ONW.combat) document.body.classList.add('online-fight');
  if (ONW.items) document.body.classList.add('online-items');
  if (ONW.items) { for (const it of [...P.pack.items, ...P.bank.items, ...Object.values(P.equip)]) if (it && it.sid) ONW.uidOf.set(it.sid, it.uid); }
  if (ONW.items) { dyeBooksUi(); kegUi(); disguiseUi(); }   // UOR-1c / UOR-9b: the dye tub and book panels
  boardsUi();   // UOR-9b / UOR-1d: the notice board and escort panel (a no-op when the offline boot already added them)
  annGateUi();   // the public moongate's picker (offline it is added with the townsfolk)
  if (ONW.magic) mageryUi();   // the spellbook panel and the Cancel button (src/magic.js); casting goes to the server (owCast)
  if (P.ghost) log('You are a ghost. Walk to a shrine or healer to be restored, or use Return to shrine.', '#ffe08a');
  refreshHud(); return true;
}
/* the first words in the log. A new character is told what matters to a player, one thing at a time (owner brief 2026-12-23, the
   first ten minutes): the log shows six lines for 12 seconds, a phone about three of them, so the six lines that used to come at once
   (over a hundred words) were gone before anyone had read where to go or how to walk. Now the errand and how to walk come first and
   stay, how to talk comes after the first steps, and the Greenhand rule, who has work for the chosen skills and the keen hour follow
   in their own time (owKeenLine holds the last one back). Anyone else is greeted and told what they were doing. */
function owWelcome(ch) {
  const fresh = !ch.lastPlayedAt, home = P.created.town === 'abeerdoom', touch = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches), k = {};
  for (const s of Object.keys(P.skills)) if (P.skills[s].v >= (fresh ? 1 : 200)) k[s] = P.skills[s].v / 10;
  if (!fresh) { owOpeningPay(); log('Welcome back, ' + P.name + '.', '#ffe08a'); if (home) { startRecs(k, true); owRecAgain(); }
    at(3, () => { const o = questObjective(), gh = ghActive() ? ` Greenhand: ${SF_GREENHAND.leftText(P.greenhand)} of protection left.` : '';   // what you were doing, once the people near you are in view
      if (o && !P.ghost) logKeep(`${o.id && gq(o.id).s === 'none' ? 'Next, if you like' : 'You were on your way'}: ${o.t}. Follow the golden arrow.${gh}`, '#ffe08a', 20); else if (gh) log(gh.trim(), SF_GREENHAND.COLOR); });
    return; }
  ONW.freshAt = GT;
  log(`Welcome to ${(SF.CREATION.TOWN[P.created.town] || {}).n || 'Anniabreen'}, ${P.name}.`, '#ffe08a');
  const rats = home && ghActive() && owOpening(); if (rats) logKeep(OPENING_LINES.rats(touch), '#ffe08a', 40);
  const o = !rats && questObjective(); if (o) logKeep(`Your first errand: ${o.t}. Follow the golden arrow.`, '#ffe08a', 40);
  logKeep(touch ? 'Drag on the left half of the screen to walk. Sprint runs.' : 'W A S D or holding the right mouse button walks; Shift runs.', '#b6a68a', 40);
  if (home) startRecs(k, true);   // the journal's suggestion is there from the first moment; its line comes later
  const x0 = P.x, y0 = P.y; let told = 0;
  const talk = () => { if (told || !ONW) return; told = 1; log(touch ? 'Tap someone, then press Interact to talk. Tap the errand at the top left for your journal.' : 'Click someone, then E talks. L opens your journal, M the map.', '#b6a68a'); };
  const watch = () => { if (told || !ONW) return; if (Math.hypot(P.x - x0, P.y - y0) > 6) talk(); else at(1, watch); }; at(2, watch); at(25, talk);   // after the first steps, or half a minute for someone who is still looking
  if (ghActive()) at(32, () => { if (ONW) logKeep(SF_GREENHAND.LINES.welcome, '#7ee08a', 20); });
  at(60, () => { if (!ONW || (P.cx.abAud || {}).n) return;   // the king has already sent them on
    if (home && (P.cx.recs || []).length) startRecs(k); else log(trainerHint(), '#b6a68a'); });
}
/* the first errand (game.js GQD.RM1, Rats at the Market): asked for the moment a new character steps out, paid for the moment it is
   done. It has no giver, so both go to the server without a counter ('at' names yourself). */
const owAutoQuest = (act, quest = 'RM1') => owSend('counter', { at: ONW.nid, op: 'quest', quest, act });
function owOpening() { if (!ONW.economy || !ONW.combat || Object.keys(gqAll()).length) return false; owAutoQuest('accept'); return true; }
/* a full pack refuses the opening errands' reward and the server keeps it (quests.ts claim); nothing asked again until the next login
   (new-player QA 2026-12-27, NPE-06). Once a second: when the pack has changed and there is room now, ask */
let OW_PAY = {};
function owAutoPay() {
  if (!ONW || !ONW.economy || P.ghost) return;
  for (const id of autoQuests()) { if (!gqReady(id)) { delete OW_PAY[id]; continue; }
    const sig = owedSig(), o = OW_PAY[id] || (OW_PAY[id] = { sig, at: GT, n: 0 }); if (GT - o.at < (o.sig === sig ? 30 * 2 ** o.n : 2)) continue;   // the first ask is owOpeningPay's; a refusal, or an answer lost with the line, is asked again after half a minute, a minute, two...
    if (!owedFits(gqPrize(GQD[id]).items)) { if (o.sig !== sig) { o.sig = sig; o.n = 0; } continue; }
    o.n = o.sig === sig ? Math.min(5, o.n + 1) : 0; o.sig = sig; o.at = GT; owAutoQuest('claim', id); }
}
function owOpeningPay() { at(1, () => { if (!ONW) return; const r = ['RM1', 'RM2'].find(gqReady); if (r) owAutoQuest('claim', r); else owBigOne(); }); }   // also at a login, when the line was cut between the last rat and the pay
/* the second errand, on the way to the king: for a newcomer who has done the first and not been to court */
function owBigOne() { if (!ONW || !ghActive() || gq('RM1').s !== 'done' || gq('RM2').s !== 'none' || (P.cx.abAud || {}).n > 0) return false; owAutoQuest('accept', 'RM2'); return true; }
/* the keen hour's first line waits its turn behind a new character's first words */
function owKeenLine(t) { const d = ONW && ONW.freshAt !== undefined ? ONW.freshAt + 85 - GT : 0; if (d > 0) at(d, () => { if (ONW) logKeep(t, '#ffe08a', 16); }); else log(t, '#ffe08a', 'skill'); }
function owResume(w) {   // a reconnect: the server's position replaces the prediction; others are re-announced
  const W = ONW; for (const e of W.remotes.values()) { if (e.chestKey !== undefined) owChestShut(e); rmEnt(e); } W.remotes.clear(); W.creatures = 0; SHIPV.list = SHIPV.list.filter(o => !o.online); SHIPV.bar = ''; SHIPV.open = null;   /* UOR-6: re-announced */ W.pending = []; W.batch = []; W.wasMoving = false;
  const y = w.you; W.ps = { x: y.x, y: y.y, stam: y.stam, sect: y.sect || 0, t: y.t || 0, lastDrain: y.ld ?? -99, sc: y.sc || 0 }; owShift(y.x, y.y); P.stam = y.stam; W.acked = y.ack; W.low = W.lowNow = 0; shipOnSelf(y.sh);
  if (W.unsure) { W.unsure = false; log('The connection dropped just as you did something. Look whether it went through before you do it again.', '#ffd27a'); }
  if (w.character && Array.isArray(w.character.ignores)) W.ignores = owIgnoreList(w.character.ignores);   // MP-08a: the server's list
  W.invBack = true;   // the inventory that follows is the first after the line came back (hsDeedTrack)
  W.hbSent = null; W.lkSent = null; W.skSent = {}; W.kitSent = null;   // MP-05-03b: tell the server the hotbar again (the change may not have reached it)
  W.seq = 0;   // a new connection numbers its intents from 0 again, as the server expects (SF-QA-016)
  W.nid = y.nid;   // after the grace ran out the server made the character anew, with a new id (SF-QA-017)
  if (P.lootOpen || P.talkTo) { closePanel(); P.lootOpen = null; P.talkTo = null; W.counter = null; } if (P.sel && P.sel !== P) P.sel = null;   // the old ids mean nothing now; the server re-announces everyone in view
  if (P.task && P.task.online && OW_TASK_STOP[P.task.kind]) { log(`${P.task.label} stopped when the connection dropped.`, '#ffb070'); P.task = null; }   // work the server let go of with the line; its bar would hang here for good
  if (W.trade) { W.trade = null; if (PANEL === 'trade') closePanel(); log('The connection dropped, so the trade was cancelled. Nothing changed hands.', '#ffb070'); }   // the server ended it when the line fell; its window here would answer nothing
  P.prep = P.held = P.poison = null;   // the server says again what is still so (World.welcomeBack)
  if (y.hp !== undefined) owVitals(y);   // health, ghost and stance as the server holds them
  owDoors(W.world, w.doors);   // the doors as they stand now (they may have moved while we were away)
  owTilesAll(W.world, w.tiles);   // MP-05-09b: and what the dungeon devices changed
  owFixtures(w.fixtures);   // MP-05-09d: and which fixtures stand used
  owGates(w.gates);   // MP-05-06b: and the Rune Gates open in the realm
  owFields(W.world, w.fields);   // MP-05-06b: and the fields standing in it
  hsSetAll(w.houses);   // MP-08h-02: and the houses standing now
  wbReset(); wildCampReset(); roadReset(); owGmDecor(w.gmdecor || null);   // camps, robberies and event props: a new connection is told again what is near, and what went meanwhile is never named
  owBar();
}
function owResync(w) {   // a resync on the same connection (SF-QA-022): the server's live self replaces ours; the live inventory ('inv') and every actor in view (actor.enter) follow
  const W = ONW; for (const e of W.remotes.values()) { if (e.chestKey !== undefined) owChestShut(e); rmEnt(e); } W.remotes.clear(); W.creatures = 0; SHIPV.list = SHIPV.list.filter(o => !o.online); SHIPV.bar = ''; SHIPV.open = null;   /* UOR-6: re-announced */
  if (P.lootOpen || P.talkTo) { closePanel(); P.lootOpen = null; P.talkTo = null; W.counter = null; } if (P.sel && P.sel !== P) P.sel = null;
  if (Array.isArray(w.doors)) owDoors(W.world, w.doors);
  owTilesAll(W.world, w.tiles); owFixtures(w.fixtures); owGates(w.gates); owFields(W.world, w.fields); hsSetAll(w.houses);
  const y = w.you; W.acked = y.ack; W.pending = W.pending.filter(i => i.s > y.ack);   // intents the server has not applied yet are replayed on its position
  const ps = { x: y.x, y: y.y, stam: y.stam, sect: y.sect || 0, t: y.t || 0, lastDrain: y.ld ?? -99, sc: y.sc || 0 };
  for (const i of W.pending) SF_MOVEMENT.step(W.world, ps, { x: i.x, y: i.y, want: i.w, sprint: i.r }, W.ctx, SF_COLLISION);
  W.ps = ps; owShift(ps.x, ps.y); P.sect = ps.sect; owTurnKeep(); P.stam = ps.stam;
  shipOnSelf(y.sh); owVitals(y); owBar(); refreshHud();
}
/* ---- a bad line (2026-12-23, docs/server/MOVEMENT.md "On a bad line") ----
   Nothing here decides anything: the server's word stands as before, and these only change how it is drawn and what the player is told.
   A correction (the server has you elsewhere than the page thought) moves the character at once and draws the difference away at
   OW_GLIDE_V m/s, instead of jumping there. Farther than OW_GLIDE_MAX is a journey, not a correction. */
const OW_GLIDE_V = 12, OW_GLIDE_MAX = 6, OWG = { x: 0, y: 0, t: 0 };
function owShift(x, y) {
  const dx = P.x - x, dy = P.y - y; P.x = x; P.y = y; if (!dx && !dy) return;
  if (!OWG.x && !OWG.y) OWG.t = performance.now();
  if (Math.hypot(OWG.x + dx, OWG.y + dy) > OW_GLIDE_MAX) { OWG.x = OWG.y = 0; P._px = P._py = undefined; return; }
  OWG.x += dx; OWG.y += dy; if (P._px !== undefined) { P._px -= dx; P._py -= dy; }
}
function owGlide() {   // once a frame (src/living.js renderInterp): what is left to draw of it
  if (!ONW || !P || !OWG.x && !OWG.y) return null;
  const now = performance.now(), d = Math.hypot(OWG.x, OWG.y), k = Math.max(0, 1 - OW_GLIDE_V * Math.min(100, now - OWG.t) / 1000 / d); OWG.t = now; OWG.x *= k; OWG.y *= k;
  return OWG.x || OWG.y ? OWG : null;
}
/* others are drawn OW_INTERP_MS in the past, which covers a state that comes a little late. On an uneven line more come later than that and
   everyone stopped and jumped, so the page looks at how late the last states were and steps further back, up to OW_INTERP_MAX, and
   comes forward again when the line is even. It moves a little a step, so nobody is seen to run or freeze for it */
function owLate(W, late) {
  const l = W.late || (W.late = []); l.push(Math.min(late, OW_INTERP_MAX)); if (l.length > 40) l.shift();
  if ((W.lateN = (W.lateN || 0) + 1) % 5) return; const s = l.slice().sort((a, b) => a - b);
  W.backTo = Math.max(OW_INTERP_MS, Math.min(OW_INTERP_MAX, s[Math.floor(s.length * .92)] + 90));
}
/* steps the server holds from a stall it has not walked yet: what is on its way beyond a round trip. While there are, the page leaves one
   step in five out, so the server's character catches up with the one on screen (what is in reach is judged where the server has you) */
function owBehind(W) {
  const n = W.pending.length; if (!(W.lowN > 0)) { W.low = W.lowNow === undefined ? 0 : W.lowNow; W.lowNow = n; W.lowN = 20; } W.lowN--; W.lowNow = Math.min(W.lowNow, n);
  const r = W.L.rtts; return r && r.length ? Math.min(W.low, W.lowNow) - Math.ceil(Math.min(...r) / OW_TICK_MS) - 3 : 0;
}
/* a tap the server has not answered: three dots over it, at once on a slow line, else only when the answer is late. A ping goes right behind
   the command (at most one on its way), and the server answers in order, so its pong says the command was heard */
const OW_NO_DOTS = new Set(['move', 'hotbar', 'target', 'war']), OW_ASK_MS = 150;
function owAsked(W) {
  const now = performance.now(), A = W.ask || (W.ask = { at: 0, last: 0, ping: 0, pinged: 0 }), t = OW_TAP;
  if (!A.at) { A.at = now; const on = now - t.t < 1500; A.x = on ? t.x : innerWidth / 2; A.y = on ? t.y : innerHeight * .4; }
  A.last = now; owAskTick(W);
}
function owAskTick(W) {
  const A = W.ask, now = performance.now(), ws = W.L.ws; if (!A) return;
  if (A.at && !A.ping && now - A.pinged > OW_ASK_MS && ws && ws.readyState === 1) { A.ping = A.pinged = now; try { ws.send(JSON.stringify({ v: ONP.PROTOCOL_VERSION, type: 'ping', p: { t: now } })); } catch (e) { } }
  const on = !!A.at && now - A.at >= (W.L.rtt > 120 ? 0 : OW_ASK_MS); if (on === !!A.on) return; A.on = on;
  let el = $('#owask'); if (!el) { el = document.createElement('div'); el.id = 'owask'; el.className = 'owask'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<i></i><i></i><i></i>'; document.body.appendChild(el); }
  if (on) { el.style.left = Math.max(30, Math.min(innerWidth - 30, A.x)) + 'px'; el.style.top = Math.max(50, A.y) + 'px'; } el.classList.toggle('on', on);
}
function owAnswered(W, t) { const A = W.ask; if (!A || !A.ping || t !== A.ping) return; A.ping = 0; if (A.last <= t) A.at = 0; owAskTick(W); }
let OW_TAP = { x: 0, y: 0, t: -1e9 };
addEventListener('pointerdown', e => { if (ONW) OW_TAP = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
/* the connection is gone, with the steps on their way. A command nobody answered may or may not have been done: the player is told, and it
   is never sent again (a second purchase is worse than a question) */
function owCut(W) { W.pending = []; W.batch = []; if (W.ask) { if (W.ask.at) W.unsure = true; W.ask.at = W.ask.ping = 0; owAskTick(W); } }
/* a press the server could not take (an amount left empty, a slip on its side): said, never swallowed, and at most once in two seconds */
function owErrorSaid(W, p) {
  const t = p.code === 'bad_payload' ? 'That could not be done: ' + p.message + '.' : p.code === 'server_error' ? 'Something went wrong on the server, so that may not have happened. Try again in a moment.' : p.code === 'rate_limited' ? 'That was too much at once. Wait a moment.' : ''; if (!t) return;
  const now = performance.now(); if (now - (W.errorAt || -1e9) < 2000) return; W.errorAt = now; log(t.replace(/\.\.$/, '.'), '#ffb070');
}
function owUnsent(W) { const now = performance.now(); if (W.L.status === 'ended' || now - (W.unsentAt || -1e9) < 2000) return; W.unsentAt = now; log('You are not connected right now, so nothing happened. Try again in a moment.', '#ffb070'); }
/* the line, in words, while it is quiet or gone (the online bar shows no words on a phone) */
function owNet(L) {
  const s = L.status === 'reconnecting' || L.status === 'connecting' ? 'Connection lost. Reconnecting…' : L.status === 'connected' && onQuiet(L, performance.now()) > ON_WEAK_MS ? 'Weak connection…' : '';
  let el = $('#ownet'); if (!el) { if (!s) return; el = document.createElement('div'); el.id = 'ownet'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  if (s && el.textContent !== s) el.textContent = s; el.classList.toggle('on', !!s);
}
/* every message sent is also a probe (MP-03-04): the server answers anything within a second (its state keepalive), so a socket
   that hears nothing ON_DEAD_MS after a step or a command is dead, found without waiting for the next 5 s ping (which put the
   time to notice anywhere between 6 and 12 s) */
function owSend(type, p) { const L = ONW && ONW.L; if (L && L.ws && L.ws.readyState === 1 && L.status === 'connected') { L.ws.send(ONP.cleanJson(JSON.stringify({ v: ONP.PROTOCOL_VERSION, type, p }))); if (!L.probeAt || L.heardAt >= L.probeAt) L.probeAt = performance.now(); if (!OW_NO_DOTS.has(type)) owAsked(ONW); return true; } if (ONW && type !== 'move' && type !== 'hotbar') owUnsent(ONW); return false; }
/* one 50 ms step of the online world (called by the game's fixed-step loop instead of the offline update) */
function onlineStep(dt) {
  GT += dt;
  for (let i = TIMERS.length - 1; i >= 0; i--) if (GT >= TIMERS[i].t) { const t = TIMERS.splice(i, 1)[0]; try { t.fn(); } catch (e) { console.error(e); } }
  for (let i = FX.length - 1; i >= 0; i--) if (GT - FX[i].t0 > FX[i].dur) FX.splice(i, 1);
  if (!P || !ONW) return; const W = ONW;
  const live = W.L && W.L.ws && W.L.ws.readyState === 1 && W.L.status === 'connected';
  for (let i = EFX.length - 1; i >= 0; i--) { const f = EFX[i]; if ((f.until && GT > f.until) || (f.k === 'proj' && GT > f.t1 + .05)) EFX.splice(i, 1); }   // what flew and landed (game.js update does this offline)
  if (live && ++W.hbTick >= 20) { W.hbTick = 0; owHotbarSync(); roadNotice(); wpNotice(); owAutoPay(); drillTalk(); leadOnWay(); }
  if (live && W.voyages) annTick();   // walking into a public moongate opens its picker, as offline (nothing opened it online before)
  const mi = moveIntent(); let moving = live && mi.want > 0 && (mi.vx || mi.vy) && W.pending.length < OW_MAX_PENDING && !(P.rooted > GT);   // MP-05-02: a Paralyzing Blow holds you (the server stands you still too)
  if (P.bandage && (P.ghost || ONW.L.status !== 'connected' || GT > P.bandage.t1 + 3)) P.bandage = null;
  if (P.stam <= 0 && P.sprintOn) { P.sprintOn = false; log('Out of stamina. Sprint off.', '#ffb070'); }
  let r; owAskTick(W);
  if (moving && owBehind(W) > 5 && (W.skip = (W.skip || 0) + 1) % 5 === 0) { r = { moved: 0, speed: P.speed }; W.skips = (W.skips || 0) + 1; }   // nothing sent, nothing walked: the character is a step behind on both sides alike
  else if (moving || (live && W.wasMoving)) {
    const inp = moving ? { s: W.seq++, x: mi.vx, y: mi.vy, w: mi.want, r: !!mi.sprint } : { s: W.seq++, x: 0, y: 0, w: 0, r: false };
    W.pending.push(inp); W.batch.push(inp);
    r = SF_MOVEMENT.step(shipWalkWorld(W.world), W.ps, { x: inp.x, y: inp.y, want: inp.w, sprint: inp.r }, W.ctx, SF_COLLISION);   // UOR-6: aboard, her deck is the ground
  } else r = SF_MOVEMENT.step(shipWalkWorld(W.world), W.ps, { x: 0, y: 0, want: 0 }, W.ctx, SF_COLLISION);
  W.wasMoving = !!moving;
  if (moving && P.task && P.task.online && Math.hypot(W.ps.x - P.task.x0, W.ps.y - P.task.y0) > .5) { log(P.task.label + ' interrupted by movement.'); P.task = null; }   // the server ends it the same way
  if (W.batch.length >= 2 || (W.batch.length && !moving)) { owSend('move', { inputs: W.batch }); W.batch = []; }
  if (r.stair) owStair(r.stair);
  P.x = W.ps.x; P.y = W.ps.y; P.sect = W.ps.sect; P.stam = W.ps.stam; P.speed = r.speed; owTurnKeep();
  if (r.moved > 0) { P.movedAt = GT; try { stepSound(r.moved); } catch (e) { } }
  W.back = (W.back || OW_INTERP_MS) + Math.max(-2.5, Math.min(20, (W.backTo || OW_INTERP_MS) - (W.back || OW_INTERP_MS)));
  const rt = performance.now() - W.back; for (const e of W.remotes.values()) { owInterp(e, rt); if ((e.folk || e.guard) && e.lunge) { e.lunge += dt / .2; if (e.lunge >= 1) e.lunge = 0; }   /* MP-04-02f: a townsperson's swing (as npcfight.js) */ if (e.recUntil && GT > e.recUntil) { e.state = 'idle'; e.recUntil = 0; e.impactT = null; } }
  if (P.armed || P.sw) try { SF.swingTick(P.sw, GT, P.stam, wDef(), dexOf(P), maxStamOf(P)); } catch (e) { }   // the server's V1.1 timer (MP-05-02b)
  if (W.counter && P.talkTo && (PANEL === 'bank' || PANEL === 'shop' || PANEL === 'trainer' || PANEL === 'guild' || PANEL === 'quest' || PANEL === 'board' || PANEL === 'shipwright') && dist(P.talkTo, P) > OW_COUNTER_REACH + .5) { closePanel(); W.counter = null; P.talkTo = null; log('You walk away from the counter.'); }
  { const q = Q(); if (q.beacon === 3 && !protAt(P.x, P.y) && Math.hypot(P.x - LM.gate.x, P.y - LM.gate.y) < 14) { q.beacon = 4; log('You pass Brine Road Gate. Full-loot wilderness rules apply out here' + (ghKeeps() ? '. ' + ghKeeps() : ': die and everything you carry stays on your body.'), '#ff9a6a'); } }   // MP-05-10c: game.js questTick's notice (this page's only)
  if (W.magic) gateTick();   // MP-05-06b: the realm's Rune Gates (src/magic.js GATES): expiry, and the 'Step through?' prompt in a mouth
  if (FIELDS.length) owFieldsExpire();   // MP-05-06b: walls fall on their own clock (the server drops them at the same moment)
  if (SHIPV.list.length || SHIPV.bar !== 'none') shipsTick(dt);   // UOR-6: the helm bar (the server sails them)
  if (P.ghost && Math.floor(GT * 2) !== Math.floor((GT - dt) * 2)) { const n = owNearShrine(); if (n !== W.nearShrine) { W.nearShrine = n; owBar(); } }
}
/* doors (MP-05-01b): the realm's doors are the server's. owDoors sets them all from a list of the closed ones (welcome, reconnect,
   resync): the game's own leaf and collider (setDoor) and the prediction's world (SF_COLLISION.setDoor) together, so the client
   predicts against the doors the server walks you against. owUseDoor asks for the state the player wants; nothing moves until the
   server's door message, which every client near the door hears at once and one farther off when it comes near (late: no sound). */
function owDoors(world, shut) {
  if (!Array.isArray(shut)) return; const c = new Set(shut);
  DOORS.forEach((d, i) => { const open = !c.has(i); SF_COLLISION.setDoor(world, i, open); if (d.open !== open) setDoor(d, open); });
}
function owDoor(p) {
  const W = ONW, d = DOORS[p.i]; if (!d || typeof p.open !== 'boolean') return;
  SF_COLLISION.setDoor(W.world, p.i, p.open);
  if (d.open !== p.open) { setDoor(d, p.open); if (!p.late) sndAt(p.open ? 'door.' + d.mat + '.open' : 'door.' + d.mat + '.close', { x: d.x + .1, y: d.y }, { key: 'door' + d.key }); }
  /* the prediction replays what the server has not applied yet against the door as it now stands; a door shut in front of you
     moves you back by the next state like any correction */
}
function owUseDoor(d) {
  if (!d || !ONW) return false; if (P.ghost) { log('You cannot do that as a ghost.', '#ffb070'); return true; }
  if (GT < (d.owAsk || 0)) return true; d.owAsk = GT + .45;
  owSend('door', { i: DOORS.indexOf(d), open: !d.open }); return true;
}
/* a stair taken (MP-05-01): the move itself is shared/movement.js, on the server and in this prediction alike; here only what the
   game shows (game.js worldTick): a dungeon stair fades in from black, names where you are, lowers the weapon and drops the target;
   a house stair does none of that. If the server disagrees, its next state moves you back like any other correction. */
function owStair(st) {
  if (st[4]) return;
  P.stairT = GT; P.armed = false; P.sel = null; FX.push({ k: 'puff', x: st[2], y: st[3], t0: GT, dur: .5 });
  log((ZONE_NAME[zoneAt(Math.floor(st[2]), Math.floor(st[3]))] || 'You climb out') + '.', '#ffe08a');
}
/* turned to your work: the walk's own facing (W.ps.sect) does not know of it and is written back every step, so the turn is kept here
   until you walk, are turned by a step, or take the combat stance. owTurn is called after faceToward(P, …) */
function owTurn() { if (ONW && ONW.ps) P.turn = [P.sect, ONW.ps.sect]; }
function owTurnKeep() { if (!P.turn) return; if (P.speed > .3 || P.war || ONW.ps.sect !== P.turn[1]) P.turn = null; else P.sect = P.turn[0]; }
function owInterp(e, rt) {
  if (e.kind === 'ship') return shipOnSync(e);   // UOR-6: a ship is where the server last put her
  const b = e.buf; while (b.length > 2 && b[1][0] <= rt) b.shift();
  let a = b[0], c = b[1] || b[0]; if (rt <= a[0] || a === c) c = a;
  let k = c === a ? 1 : Math.min(1, Math.max(0, (rt - a[0]) / (c[0] - a[0])));
  if (k > 0 && k < 1 && Math.hypot(c[1] - a[1], c[2] - a[2]) > 8) k = 1;   // a stair taken (MP-04-02e: townsfolk going to bed upstairs): there, not slid across the map
  e.x = a[1] + (c[1] - a[1]) * k; e.y = a[2] + (c[2] - a[2]) * k; e.sect = c[3]; e.speed = rt - b[b.length - 1][0] > 150 ? 0 : c[4];
  if (SHIPV.list.length) { const l = b[b.length - 1]; if (shipOnDeck(l[1], l[2])) { e.x = l[1]; e.y = l[2]; e.sect = l[3]; } }   // UOR-6: on a deck, with her (not drawn in the past while she is not)
  if (e.turn) { if (e.speed > .3 || e.turn[1] !== b[b.length - 1][3]) e.turn = null; else e.sect = e.turn[0]; }   // turned to its work (src/npc3d.js toilAt) until it walks or the server turns it
}
/* tick cost at 200 players (2026-12-19, server SEND_PACE): a busy server may write two ticks' states in one go, so a move is placed by
   the server tick it was made in, not by when it arrived. The clock offset is the quickest arrival seen (arrival less tick × 50 ms):
   it drops at once to a quicker one and creeps up slowly (a drifting clock, a slower route), and a stamp is never later than the
   arrival itself. With every state on time this is the arrival time, as before. */
const OW_TICK_MS = (ONP && ONP.TICK_MS) || 50;
function owStamp(W, tick, now) {
  if (typeof tick !== 'number') return now;
  const d = now - tick * OW_TICK_MS;
  if (W.tOff === undefined || d < W.tOff || d - W.tOff > 1000) W.tOff = d; else W.tOff += (d - W.tOff) * .01;
  return Math.min(now, tick * OW_TICK_MS + W.tOff);
}
/* a move row [nid, x, y, sect, speed] into a body's buffer at stamp t, never before the buffer's last sample (one that came in with
   an enter, stamped on arrival) */
function owPush(e, t, mv) { const b = e.buf, l = b[b.length - 1]; b.push([l && l[0] > t ? l[0] : t, mv[1], mv[2], mv[3], mv[4]]); if (b.length > 64) b.shift(); }   // 64: a page in the background draws nothing and takes none out
function owMessage(m) {
  const W = ONW, p = m.p, now = performance.now();
  if (m.type === 'state') {
    const y = p.you; W.acked = y.ack; const at = owStamp(W, p.tick, now); owLate(W, now - at);
    W.pending = W.pending.filter(i => i.s > y.ack);
    const ps = { x: y.x, y: y.y, stam: y.stam, sect: y.sect, t: y.t, lastDrain: y.ld, sc: y.sc || 0, sl: y.sl || 0 };   // sl: a Hamstring's end on the movement clock (the PvP law, part 3b)
    if (y.hp !== undefined) shipOnSelf(y.sh);   // UOR-6: aboard (the ship's nid) or ashore; the moves below put her where the server has her
    for (const mv of p.moves) { const e = W.remotes.get(mv[0]); if (e && e.kind === 'ship') { owPush(e, at, mv); shipOnSync(e); } }
    const ww = shipWalkWorld(W.world);
    for (const i of W.pending) SF_MOVEMENT.step(ww, ps, { x: i.x, y: i.y, want: i.w, sprint: i.r }, W.ctx, SF_COLLISION);
    const err = Math.hypot(ps.x - W.ps.x, ps.y - W.ps.y); if (err > 1e-6) { W.corrections++; W.lastErr = err; }
    W.ps = ps; owShift(ps.x, ps.y); P.stam = ps.stam;
    if (y.hp !== undefined) owVitals(y);
    for (const mv of p.moves) { const e = W.remotes.get(mv[0]); if (e) owPush(e, at, mv); }
  } else if (m.type === 'actor.enter') {
    if (W.remotes.has(p.nid)) return;
    if (p.kind === 'remains') { owRemainsEnter(p, now); return; }
    if (p.kind === 'npc') {   // a banker or shopkeeper at their post (Server Economy v1), drawn like the offline townsfolk
      const e = { kind: 'npc', online: true, keeper: true, id: 3e6 + p.nid, nid: p.nid, role: p.role, name: p.name, counter: p.counter, town: p.town || null, x: p.x, y: p.y, sect: p.sect || 0, speed: 0, hp: 1, max: 1, buf: [[now, p.x, p.y, p.sect || 0, 0]], ...(p.quit ? { quit: true } : {}) };   // UOR-4a: quit, a player vendor that could not be paid
      e.actorId = owAid(e); W.remotes.set(p.nid, e); ents.push(e); return;
    }
    if (p.kind === 'folk') { owFolkEnter(p, now); return; }   // MP-04-02: a townsperson going about their day
    if (p.kind === 'guard') { owGuardEnter(p, now); return; }   // MP-04-03: a guard of the town watch
    if (p.kind === 'creature') {   // a server creature, drawn by the game's own creature art (bestiary sheet, legacy sheet or procedural)
      if (p.summon && p.owner) { owSummonEnter(p, now); return; }   // MP-05-06b: a summon (yours, or someone else's)
      if (!MON[p.type]) return; bsWarm(p.type);
      if (p.owner) { owPetEnter(p, now); return; }   // MP-05-07: a tamed pet (yours, or someone else's)
      const e = { kind: 'mon', online: true, id: 1e6 + p.nid, nid: p.nid, type: p.type, ...(SF_RAREHUES.ok(p.type, p.hue) ? { hue: p.hue } : {}), ...(p.aloft ? { aloft: true } : {}), name: p.name || MON[p.type].n, x: p.x, y: p.y, sect: p.sect, speed: p.speed, hp: p.hp, max: p.max, state: 'idle', buf: [[now, p.x, p.y, p.sect, p.speed]] };
      if (MON[p.type].scout) e.actorId = 'mon:' + p.type + ':' + p.nid;   // a human foe is dressed by its actor id (src/wardrobe.js): without one src/npc3d.js drew nothing but its name and shadow
      W.remotes.set(p.nid, e); ents.push(e); W.creatures = (W.creatures || 0) + 1; owBar();
      if (typeof p.say === 'string' && p.say) { e.state = 'tele'; e.st = GT; e.atkSt = GT; e.atkRow = e.sect || 0; e.mode = 'melee'; e.recUntil = GT + ((MON[p.type] && MON[p.type].tele) || .6) + 2; try { say(e, p.say); monSound(e, 'idle'); } catch (er) { } }   // MP-04-04c: out of hiding with a shout ('Ambush!'), its blow already winding up (game.js aiMon)
      return;
    }
    const e = { kind: 'remote', id: 'r' + p.nid, nid: p.nid, characterId: p.characterId, name: p.name, form: OW_FORM(p.form), title: p.title, look: CR.normalizeLook(p.appearance || {}), equip: Object.assign(emptyEquip(), p.equip || {}), ghost: !!p.ghost, gh: !!p.gh, gd: !!p.gd, toil: WFX.toil(p.wk), mount: typeof p.rd === 'string' && MON[p.rd] ? p.rd : null, mountHue: typeof p.rd === 'string' && SF_RAREHUES.ok(p.rd, p.rh) ? p.rh : undefined, mountCoat: SF_RAREHUES.coatOk(p.rc) ? p.rc : undefined, g: Number.isSafeInteger(p.g) ? p.g : 0, ga: typeof p.ga === 'string' ? p.ga.slice(0, 4) : '', bs: OW_BS[p.bs] || '', sc: OW_STD_TOWN[p.sc] ? p.sc : '', noto: SF_LAW.LONG[p.noto] || 'innocent',   // MP-08c: guild and abbreviation   // the PvP law: grey or red (docs/design/PVP_LAW.md)
      x: p.x, y: p.y, sect: p.sect, speed: p.speed, hp: 1, max: 1, buf: [[now, p.x, p.y, p.sect, p.speed]] };
    W.remotes.set(p.nid, e); ents.push(e); owBar();
  } else if (m.type === 'combat') owCombat(p);
  else if (m.type === 'inv') owInventory(p);
  else if (m.type === 'remains') owRemainsItems(p);
  else if (m.type === 'counter') owCounter(p);
  else if (m.type === 'gather') owGather(p);
  else if (m.type === 'gain') owGain(p);
  else if (m.type === 'craft') owCraft(p);
  else if (m.type === 'door') owDoor(p);
  else if (m.type === 'tiles') owTiles(W.world, p.set);
  else if (m.type === 'chest') owChestMsg(p);
  else if (m.type === 'fixture') owFixtureMsg(p);
  else if (m.type === 'folk') owFolk(p);
  else if (m.type === 'trade') owTrade(p);   // MP-06-02
  else if (m.type === 'actor.leave') { const e = W.remotes.get(p.nid); if (e) { W.remotes.delete(p.nid); if (e.kind === 'ship') { shipOnLeave(e); return; } if (e.kind === 'mon' && !e.ownedBy) W.creatures--; if (P.lootOpen === e) { closePanel(); P.lootOpen = null; } if (P.talkTo === e) { closePanel(); P.talkTo = null; W.counter = null; } if (P.sel === e) P.sel = null; if (e.chestKey !== undefined) owChestShut(e); rmEnt(e); owBar(); } }
}
/* MP-04-02: the townsfolk online (server/src/world/townsfolk.ts). The server walks them through their day; the page draws them as
   the offline game does: the wardrobe dresses them by their actor id, town and home (src/wardrobe.js), for work or rest by what
   they are doing (outfitState reads life.doing and life.goal.act). They keep no counter and take no orders; a tap within reach gets
   a word (MP-04-02b, owFolkTalk). */
function owFolkEnter(p, now) {
  const e = { kind: 'npc', online: true, folk: true, id: 4e6 + p.nid, nid: p.nid, actorId: p.id, role: p.role, name: p.name, town: p.town || null, home: { x: p.hx, y: p.hy },
    life: { prof: p.prof, town: p.town, doing: p.doing, goal: { act: p.act } }, seated: !!p.sit, x: p.x, y: p.y, sect: p.sect || 0, speed: p.speed || 0, hp: p.max ? p.hp : 1, max: p.max || 1, buf: [[now, p.x, p.y, p.sect || 0, p.speed || 0]] };
  if (p.noto) e.noto = SF_LAW.LONG[p.noto] || 'innocent';   // MP-04-04e part 3: an Ashfen outlaw, grey or red
  if (p.road) { e.road = true; e.downed = p.act === 'wounded'; } else if (p.max) e.fights = true;   // MP-04-01c: Tobin and Hale can be struck (their health comes with them)
  if (p.dest) e.dest = p.dest;   // MP-04-01b: the travelling merchant's next market
  /* MP-04-04d: a wandering adventurer wears its archetype's kit (advMake: SIM.ADV_STYLES' weapon, shield and armour) with its own look */
  if (p.role === 'adventurer' && p.style && SIM.ADV_STYLES[p.style]) { const D = SIM.ADV_STYLES[p.style]; e.advOn = p.style; e.equip = emptyEquip(); if (D.weapon) e.equip.weapon = advItem(D.weapon); if (D.shield) e.equip.shield = advItem(D.shield);
    for (const id of D.wear) { const s = SF.ITEMS[id] && SF.ITEMS[id].slot; if (s && !e.equip[s]) e.equip[s] = advItem(id); }
    e._gLook = GEAR.npcLook(p.id || p.name, { body: p.look && p.look.body, cloth: p.look && p.look.cloth }); e._kit = e.equip; owAdvGhost(e, p.act === 'ghost'); }
  if (p.prof === 'trader') { e.stall = true; e.counter = 'shop'; }   // MP-04-01d: at a market he keeps a shop counter (the server says when it is open)
  if (p.prof === 'carter') { e.life.cart = p.cart || 0; Object.defineProperty(e, 'towing', { get() { const g = this.life && this.life.goal; return g && /^cart/.test(g.act) ? 'orecart' : null; } }); }   // MP-04-02f: the ore cart behind him (src/mynoc.js mynocTow), as offline
  ONW.remotes.set(p.nid, e); ents.push(e);
}
/* MP-04-04e part 2: a fallen adventurer's ghost walks to a healer (act 'ghost'): drawn as a ghost, its kit on its body */
function owAdvGhost(e, g) { if (!e.advOn || !!e.ghost === g) return; e.ghost = g; e.equip = g ? emptyEquip() : e._kit; e._wdSig = null; }
function owFolk(p) { const e = ONW.remotes.get(p.nid); if (e && e.keeper) return owKeeperDo(e, p); if (!e || !e.folk) return; e.life.doing = p.doing; e.life.goal = { act: p.act }; e.seated = !!p.sit; owAdvGhost(e, p.act === 'ghost');
  if (e.road) { e.downed = p.act === 'wounded'; if (e.downed) e.speed = 0; if (Number.isFinite(p.hp)) e.hp = p.hp; }   // a passer-by hurt or helped (server/src/world/rescue.ts)
  if (e.stall && p.act === 'travel' && P.talkTo === e && ONW.counter) { closePanel(); ONW.counter = null; P.talkTo = null; }   // MP-04-01d: he packs up his stall
  if (p.cart !== undefined) e.life.cart = p.cart; if (p.dest) e.dest = p.dest; if (p.swing) { e.lunge = .001; if ((e.nid + Math.floor(GT)) % 9 === 0 && dist(e, P) < 16) sndAt('swing.hammer', e, { gain: .3 }); }   /* MP-04-02f: the ore cart's load, a recruit's swing at the drill */
  if (p.saw && typeof p.say === 'string') e.saw = { say: p.say, t: GT };   // what a passer-by saw (server/src/world/witness.ts): a tap has them say it again
  if (typeof p.say === 'string' && p.say) try { say(e, p.say, p.saw ? 6 : SF_FOLKTALK.sayFor(p.say)); } catch (er) { } }   // MP-04-02b: a line overhead (a fright, a word at supper, Zzz); MP-04-02c: sit, at an inn's chair (src/npc3d.js draws the pose)
/* MP-04-02h: a keeper's routine at the post (server/src/world/keepers.ts; offline src/mynoc-people.js mypDo): Brega's hammer at the
   anvil, the veteran's drill swing, a line overhead (a drill call, the fiddler's set). Where she walks comes in the state moves. */
function owKeeperDo(e, p) {
  if (p.swing) { e.lunge = .001; if (dist(e, P) < 16) { if (p.act === 'forge') sndAt('craft.smith', e, { gain: .45, key: 'mypforge' + e.nid }); else if ((e.nid + Math.floor(GT)) % 9 === 0) sndAt('swing.hammer', e, { gain: .3 }); } }
  if (typeof p.say === 'string' && p.say) try { say(e, p.say); } catch (er) { }
}
/* MP-04-03: the town watch online (server/src/world/watch.ts). A guard stands at his post, goes for a grey or red character in his
   town and swings his glaive (combat hit/miss with his nid as the attacker); the wardrobe dresses him in his town's uniform as offline
   (src/wardrobe.js, role 'guard'). Nobody can strike a guard online; a tap gets a word. */
/* PL-09-01: the wardrobe dresses a person by a stable actor id (src/npc3d.js n3Look). Offline the simulation names everyone (game.js
   simAdopt); here a keeper gets the same id from their name, and a guard, whose name
   repeats, one with the nid. Without it they had no figure at all since the old sprites went (v0.322): a name and a shadow behind every
   counter */
function owAid(e) { return 'npc:' + SIM.slug(e.name) + (e.guard ? ':' + e.nid : ''); }
function owGuardEnter(p, now) {
  const e = { kind: 'npc', online: true, guard: true, id: 5e6 + p.nid, nid: p.nid, role: 'guard', name: p.name, town: p.town || null, x: p.x, y: p.y, sect: p.sect || 0, speed: p.speed || 0, hp: 1, max: 1, buf: [[now, p.x, p.y, p.sect || 0, p.speed || 0]] };
  if (p.bs === 'o' || p.bs === 'p') { e.bs = OW_BS[p.bs] || ''; e.side = p.bs; e.town = null; if (p.max > 1) { e.hp = p.hp; e.max = p.max; } }   // BW-07: a side's hired guard at a held town's standard (its name says whose; the wardrobe's plain guard)
  e.actorId = owAid(e); ONW.remotes.set(p.nid, e); ents.push(e);
}
function owGuardTalk(e) {
  if (P.ghost) return; if (dist(e, P) > 2.5) { log('Walk up to the ' + String(e.name).split(',')[0] + ' to talk.'); return; }
  say(e, P.onlineNoto === 'murderer' ? 'You will hang for what you have done!' : pick(ANN_SAY.guard));
}
/* MP-04-02b: a tap on a townsperson within reach: a word for you, from the game's own lines (townlife.js lifeTalk) by what they are
   doing; asleep, Zzz; sheltering, the warning. It changes nothing and only your page shows it. */
const OW_SAW_S = 45;   // seconds a passer-by will repeat what they saw (docs/server/ROAD_WITNESS.md)
function owFolkTalk(e) {
  if (P.ghost) return; if (/^esc:/.test(e.actorId || '')) { say(e, pick(['Lead on, I will keep close.', 'Mind the road.', 'How far is it?']), 3); return; }   // UOR-1d: an escorted traveller
  if (dist(e, P) > 2.5) { log('Walk up to ' + String(e.name).split(',')[0] + ' to talk.'); return; }
  if (e.downed) { const nm = String(e.name).split(',')[0]; log(SF.count(P.pack, 'bandage') ? `${nm} lies wounded. Press Bandage to help.` : `${nm} lies wounded. A bandage would help.`, '#ffb070'); return; }
  if (e.saw && GT - e.saw.t < OW_SAW_S) { say(e, e.saw.say, 6); return; }
  const L = e.life, act = L.goal && L.goal.act, first = (P.name || 'friend').split(' ')[0];
  if (act === 'sleep' && L.doing === 'sleep') { say(e, 'Zzz…'); log(String(e.name).split(',')[0] + ' is asleep.', '#b6a68a'); return; }
  if (act === 'shelter') { say(e, pick(LIFE_LINES.shelter)); return; }
  /* MP-04-01b: the travelling merchant on the road and Hale, his caravan guard (townlife.js lifeTalk) */
  if (L.prof === 'trader' && act === 'travel') { say(e, 'On the road to ' + (e.dest === 'vespar' ? 'Vespar' : 'Mynoc') + '. Find me at the market there.'); return; }
  if (L.prof === 'adventurer') { say(e, act === 'town' ? pick(['Resting up before the next hunt.', 'The wilds pay, if you live to sell what you find.', 'Watch the roads at night, friend.']) : act === 'help' ? 'No time to talk! Someone needs help!' : act === 'fight' || act === 'flee' ? 'Not now!' : pick(['Good hunting out here.', 'Plenty of game past the fields.', 'Keep your blade ready.'])); return; }   // MP-04-04d
  if (e.stall && ONW.economy) return owOpenCounter(e);   // MP-04-01d: at a market, his stall (townlife.js lifeTalk: the shop while he sells)
  if (act === 'escort') { say(e, L.doing === 'walk' ? pick(['Keep moving, friend. Bandits work this road.', 'Eyes on the rocks. That is where they hide.']) : pick(['I keep Tobin alive between the towns.', 'The road between Mynoc and Vespar is not safe. Brigands in the rocks.'])); return; }
  const met = e.metAt && GT - e.metAt < 600; e.metAt = GT;
  say(e, (met ? pick(['Hello again, ', 'Oh, ', 'Good day, ']) + first + '. ' : '') + pick(LIFE_LINES[L.doing] || LIFE_LINES[act] || LIFE_LINES.wander));
}
/* MP-05-09e: the dungeons' summoners online (server/src/world/summons.ts), shown with the offline lines (gmTick, srTick, whTick) */
const OW_SUMMON = { false_king: ['The False King\'s image splits: two reflections step out of him.', '#d8b0ff'], gilded_wyrm: ['The Gilded Wyrm hisses, and the gold around it begins to crawl: its brood!', '#b8e04a'],
  sorrow_lich: ['The Lich of Sorrowstone lifts its hands, and the sarcophagi grind open: grave knights rise!', '#a8d8ff'],
  archdaemon: ['The Archdaemon tears two bound daemons out of the altar fire!', '#ff6a4a'] };
function owFlood(left) {
  if (typeof WHS === 'undefined') return; const until = GT + left;
  for (const q of WHS.pools) { q.until = until; if (q.p) q.p.on = 1; }
  setTimeout(() => { for (const q of WHS.pools) if (q.until <= GT + .5) { q.until = 0; if (q.p) q.p.on = 0; } }, left * 1000 + 100);
}
function owSummonNews(p, a, t, me) {
  const rg = typeof whReduced === 'function' && whReduced();
  if (p.k === 'flood') { owFlood(p.left || 40); return; }
  if (p.k === 'burn') { if (t) floater(t.x, t.y, '-' + p.dmg, '#ff6a4a'); if (me && GT >= (ONW.burnSay || 0)) { ONW.burnSay = GT + 6; log(rg ? 'The black water burns like ice. Get out of it!' : 'The blood burns like acid. Get out of it!', '#ff6a4a'); } return; }
  if (a && p.say) try { say(a, p.say); } catch (e) { }
  try { snd('combat.warn'); } catch (e) { }
  if (p.kind === 'tithe_priest' || p.kind === 'tithe_high_priest') log(`${(a && a.name) || 'A Tithe-priest'} slashes a palm and calls a bound daemon!`, '#ff6a4a');
  else if (p.kind === 'archdaemon' && p.stage === 1) { log(rg ? 'The Archdaemon roars, and black water wells up through the floor of the hall!' : 'The Archdaemon roars, and the blood channels overflow: the hall floods red!', '#ff6a4a'); owFlood(40); }
  else if (OW_SUMMON[p.kind]) log(OW_SUMMON[p.kind][0], OW_SUMMON[p.kind][1]);
}
/* ---------- online combat (Server Combat v1): the server swings and strikes; the client shows what it was told ---------- */
const owEnt = nid => nid === (ONW && ONW.nid) ? P : ONW && ONW.remotes.get(nid);
function owVitals(y) {
  const W = ONW, was = P.ghost; owGhSelf(y); owNotoSelf(y); P.hp = y.hp; if (Number.isFinite(y.mana)) P.mana = y.mana; /* MP-05-06: mana is the server's */ if (y.hpMax) P.max = y.hpMax; P.ghost = !!y.ghost; const since = performance.now() - (ONW.warAt || -1e9), fresh = since < 1500; if (since > Math.min(1500, (W.L.rtt || 0) + 250)) P.armed = !!y.armed; else if (P.ghost) P.armed = false;   /* just after Attack was pressed a slow line still brings states from before it: the button blinked off and on */ if (typeof y.war === 'boolean' && !fresh) { if (P.war !== y.war) { P.war = y.war; P.drawn = y.war; } } else if (fresh) { if (!P.war) P.armed = false; } else if (P.armed) P.war = true; if (P.ghost) P.war = false; P.hidden = !!y.hid; P.stepBudget = y.hid ? (y.qs || 0) : 0; if (y.iv || (P.mg && P.mg.invis)) (P.mg || (P.mg = {})).invis = y.iv ? GT + y.iv : 0;   /* MP-05-06b: iv, the veil's seconds left (magicChips: 'invisible') */   /* MP-05-08a: hidden is the server's */ // v0.81: the server's stance wins, except just after a local toggle (a state sent before the server heard it)
  if (P.armed) { const e = W.remotes.get(y.armed); P.armT = e || null; if (e && !P.sel) P.sel = e; } else P.armT = null;   // controls C8: the server's swing target is its own (P.armT, the red outline); cycling the selection never snaps back or moves it (src/targeting.js)
  if (P.ghost !== was) { W.ctx = Object.assign(SF_MOVEMENT.ctxFor(SF, P), { ghost: P.ghost }); if (!P.ghost) { P.ghostAt = 0; P.report = null; log(`You are restored to life at ${Math.round(100 * y.hp / (y.hpMax || SF.maxHp(P)))}% health.` + owBodyLine(' '), '#ffe08a'); try { snd('player.revive'); } catch (e) { } } else P.ghostAt = GT; owBar(); refreshHud(); }
}
/* the Greenhand standing online: the server's word. you.gh = minutes left while it lasts; combat { k: 'gh', ph, msg, t } tells the
   character a creature held back, the standing ended or the renouncing line was heard, and everyone in view that it ended (off) */
/* the PvP law online (docs/design/PVP_LAW.md): your notoriety is the server's (you.noto, you.cl: a criminal's seconds left); the
   game's law (src/law.js notoOf, lawNameTag) reads it from here while you are online */
function owNotoSelf(y) { P.onlineNoto = SF_LAW.LONG[y.noto] || 'innocent'; P.crimLeft = Number.isFinite(y.cl) ? { s: y.cl, at: GT } : null; }
function owLaw(p, a) {
  if (p.msg) log(p.msg, p.ph === 'cleared' || p.ph === 'reported' || (p.ph === 'cry' && p.msg === SF_LAW.LINES.watchComes) ? '#7ee08a' : p.ph === 'cry' ? '#ffb070' : p.ph === 'attacked' ? '#ffb070' : '#ff6a5a');
  if (p.ph === 'attacked' && a && a !== P && !P.sel) { P.sel = a; a.nameUntil = GT + 3; }   // who attacks you is in sight at once
  if (p.ph === 'report' || p.ph === 'reported') { const l = Array.isArray(p.list) ? p.list : []; P.report = l.length ? { name: l[0].name, id: l[0].id, online: true, more: l.length - 1 } : null;
    if (p.ph === 'report' && l.length) log('You were murdered. Use the button on the ghost panel to report ' + l.map(o => o.name).join(', ') + '.', '#ffe08a'); }
  if (p.ph === 'loss') try { snd('player.death'); } catch (e) { }
  owBar(); refreshHud();
}
function owGhSelf(y) { if (ONW) ONW.guideMe = !!y.gd; const G = SF_GREENHAND; P.greenhand = Number.isFinite(y.gh) && y.gh > 0 ? { s: Math.max(0, G.PLAY_S - y.gh * 60), end: null } : P.greenhand && P.greenhand.end ? P.greenhand : { s: 0, end: 'time' }; }
function owGreenhand(p, t, me) {
  if (p.off && t && t.kind === 'remote') t.gh = false;
  if (!me) return;
  if (p.msg) log(p.msg, p.ph === 'armed' ? '#ffb070' : '#7ee08a');
  if (p.ph === 'ended' || p.ph === 'renounced') { P.greenhand = { s: 0, end: p.ph === 'ended' ? 'time' : 'renounced' }; refreshHud(); }
}
function owCombat(p) {
  const W = ONW, a = owEnt(p.a), t = owEnt(p.t), me = t === P, mine = a === P;
  if (p.k === 'hide') { owHideNews(p); return; }   // MP-05-08a
  if (p.k === 'lore') { owLoreNews(p); return; }   // MP-05-08d
  if (p.k === 'track') { owTrackNews(p); return; }   // UOR-1e
  if (p.k === 'lock') { owLockNews(p); return; }   // UOR-1e
  if (p.k === 'ship') { shipOnNews(p); return; }   // UOR-6 step 2 (src/ships.js)
  if (p.k === 'ride') { if (typeof owRideNews === 'function') owRideNews(p, t); return; }   // UOR-5c (src/mounts.js)
  if (p.k === 'bard' || p.k === 'song') { owSongNews(p); return; }   // MP-05-08c
  if (p.k === 'theft') { owTheftNews(p, me); return; }   // MP-05-08b
  if (p.k === 'shout') { if (t && typeof p.say === 'string' && p.say) try { say(t, p.say); } catch (e) { } return; }   // MP-05-08b: a creature that caught a thief
  if (p.k === 'vendor') { if (typeof vnNews === 'function') vnNews(p); return; }   // UOR-4a: player vendors
  if (p.k === 'house') { hsNews(p); return; }   // MP-08h-02: houses placed and taken down, the survey's answer
  if (p.k === 'refused' && p.what === 'house') hsRefused(p.reason);
  if (p.k === 'refused' && p.what === 'guide') { owGuide().err = p.reason || 'Not now.'; owGuide().sending = false; log(owGuide().err, '#ffb070'); if (PANEL === 'helppage') renderPanel(true); return; }   // UOR-9c
  if (p.k === 'refused' && p.what === 'help') { owHelp().err = p.reason || 'Not now.'; log(owHelp().err, '#ffb070'); if (PANEL === 'helppage') renderPanel(true); return; }   // MP-08d
  if (p.k === 'refused') { if (p.what === 'gather' || p.what === 'craft' || p.what === 'chest' || p.what === 'hide' || p.what === 'thief' || (p.what === 'lock' && P.task && P.task.kind === 'owlock') || (p.what === 'item' && P.task && P.task.kind === 'owappraise')) P.task = null; log(p.reason || 'Not now.', '#ffb070'); return; }
  if (p.k === 'gate') { owGateOpen(p); return; }   // MP-05-06b: a Rune Gate opened in the realm
  if (p.k === 'voyage') { owVoyaged(p); return; }   // UOR-1e: you sailed, crossed on the ferry or stepped out of a moongate
  if (p.k === 'quest') { owQuest(p); return; }
  if (p.k === 'deeds') { owDeeds(p); return; }   // docs/design/DEEDS.md
  if (p.k === 'altar') { if (typeof altOnNews === 'function') altOnNews(p); return; }   // SBX-10: a blood altar's state and lines (server/src/world/altars.ts)
  if (p.k === 'warband') { wbOnNews(p); return; }   // the warband abroad in the realm (src/warband.js)
  if (p.k === 'gmdecor') { owGmDecor(p.list); return; }   // SBX-8: an event's props changed
  if (p.k === 'hearthwake') { if (typeof hwServer === 'function') hwServer(p); log(p.on ? 'Hearthwake has begun: warm hearth till dawn!' : 'Hearthwake is over for this year.', '#ffe08a'); if (PANEL) renderPanel(true); return; }   // MP-05-10: the optional quests
  if (p.k === 'gh') { owGreenhand(p, t, me); return; }
  if (p.k === 'keen') { if (me) owKeenLine(p.msg || (p.on ? SF.SK.POWER_LINES.begins : SF.SK.POWER_LINES.ends)); return; }   // the keen hour (SF.SK.POWER)
  if (p.k === 'square') { if (me && SF.SKILL[p.skill]) log(`You feel you have learned all you can of ${SF.SKILL[p.skill].n} here for now. Move on a little way.`, '#b8c8d8', 'skill'); return; }   // 8x8 gain squares (SF.SK.MACRO)   // the Greenhand standing (shared/greenhand.js)
  if (p.k === 'noto') { if (t && t !== P) t.noto = SF_LAW.LONG[p.n] || 'innocent'; return; }   // the PvP law: someone in view turned grey, red or blue
  if (p.k === 'law') { owLaw(p, a); return; }
  if (p.k === 'guard') { if (t && typeof p.say === 'string' && p.say) try { say(t, p.say); } catch (e) { } return; }
  if (p.k === 'road') { roadEvent(p); return; }   // what a robbery left on the cart road (src/roadscene.js)
  if (p.k === 'raid') { if (p.ph === 'strike' && P && Math.hypot(p.x - P.x, p.y - P.y) < 40) log('Bandits burst from cover on the cart road and fall on Tobin!', '#ff8a6a'); return; }   // MP-04-01c (ambStrike)   // MP-04-03: a guard's challenge, a townsperson's cry for the guards
  if (p.k === 'field' || p.k === 'unfield' || p.k === 'gateshut' || p.k === 'fieldhit') { owFieldEvent(p, a, t, me); return; }   // MP-05-06b: the walls and Dispel Field
  if (p.k === 'toil') { if (Array.isArray(p.l)) for (const r of p.l) { const e = Array.isArray(r) && owEnt(r[0]); if (e && e !== P) e.toil = WFX.toil(r.slice(1)); } return; }   // others at work: what they began or ended; WFX draws the strokes
  if (p.k === 'node') { owNode(p.x, p.y, p.empty ? { n: 0 } : null); return; }
  if (p.k === 'wildcamp') { wildCampEvent(p); return; }   // random camps: what stands near (src/wildcamps.js)
  if (p.k === 'camp') { if (p.ph === 'cleared') log((p.name || 'The camp') + ' falls silent. Nothing will stir here for a good while.', '#ffe08a'); return; }   // MP-04-04a (ecology.js ecoCampCleared)
  if (p.k === 'carved') { const e = ONW.remotes.get(p.t); if (e) e.skinned = true; if (P.sel === e || P.lootOpen === e) refreshHud(); return; }   // MP-05-04b: someone carved those remains
  if (p.k === 'campfire') { if (p.on) try { sndAt('world.hearth', { x: p.x + .5, y: p.y + .5 }, { gain: .6 }); } catch (e) { } return; }   // MP-05-05b: the fire-pit tile itself comes as tiles
  /* MP-05-09b: a chest's trap fires (game.js springChestTrap), a mimic wakes (src/liarskeep.js lkSpring), a lever is thrown */
  if (p.k === 'trap' && p.how === 'snare') return owSnareSprung(p, t, me);
  if (p.k === 'trap' && p.how === 'rune') { owRuneBurst(p, t, me); return; }   // MP-05-06b: a Rune Trap's spark
  if (p.k === 'trap') { const at = { x: p.x + .5, y: p.y + .5 }, tc = [...CHESTS.values()].find(o => o.x === p.x && o.y === p.y); if (tc) { tc.trap = 0; tc.trapSeen = false; }   // MP-05-09c: a found trap is spent (W is ONW in here, not the map's width)
    try { sndAt('trap.spring', at); } catch (e) { } WFX.trap(p.how === 'boom' ? 'fire' : 'gas', at.x, at.y); if (p.how === 'boom') { FX.push({ k: 'boom', x: at.x, y: at.y, r: .8, t0: GT, dur: .5 }); if (t && p.dmg) floater(t.x, t.y, '-' + p.dmg, '#ff8a6a'); }
    if (me) log(p.how === 'boom' ? 'The chest explodes in your face!' : 'A poison needle pricks your finger!', p.how === 'boom' ? '#ff8a6a' : '#7be07b'); return; }
  if (p.k === 'mimic') { if (t) try { say(t, '*the lid snaps open*'); } catch (e) { } if (owEnt(p.by) === P) { log('The chest grins at you. It is a mimic!', '#ff8a6a'); try { snd('combat.warn'); } catch (e) { } } return; }
  if (p.k === 'fixture') { owFixtureSeen(p); return; }   // MP-05-09d
  if (p.k === 'treasure') { try { sndAt('gather.mine', { x: p.x + .5, y: p.y + .5 }); } catch (e) { } if (owEnt(p.by) !== P) floater(p.x + .5, p.y + .5, 'treasure!', '#ffe08a'); return; }   // MP-05-09f: someone dug up a chest
  if (p.k === 'banished') { if (t && t.summon) { owSummonGone(p, t); return; } if (t) floater(t.x, t.y, 'banished', '#ff8a6a'); return; }
  if (p.k === 'conjure') { owConjured(p, a); return; }   // MP-05-06b: a summon answers
  if (p.k === 'summon' || p.k === 'flood' || p.k === 'burn') { owSummonNews(p, a, t, me); return; }   // MP-05-09e
  if (p.k === 'pet') { owPetNews(p, t); return; }   // MP-05-07
  if (p.k === 'lever') { if (owEnt(p.by) === P) log('You throw the lever. Somewhere close, stone grinds aside: that wall was a lie.', '#e8d8b0'); const l = typeof LK !== 'undefined' && LK.levers[p.i]; if (l) try { sndAt('door.iron.open', l, { key: 'lklever' }); } catch (e) { } return; }   // MP-05-04: a node in view emptied (a stump, a spent face) or back
  /* MP-02-03: item and counter commands are confirmed once the server's database holds them; a failed write is told at once
     and confirmed late when the retry is in */
  if (p.k === 'unsaved') { log(p.reason || 'The server could not save that yet.', '#ffb070'); return; }
  if (p.k === 'saved') { if (p.late) log('Saved.', '#a0e0a0'); return; }
  if (p.k === 'breath' || p.k === 'soar' || p.k === 'land') { drgNews(p, a); return; }   // dragons (src/dragons.js)
  if (p.k === 'tele' && a && a.kind === 'mon') { const s0 = a.state; a.state = 'tele'; a.st = GT; a.atkSt = GT; a.atkRow = a.sect || 0; a.mode = p.mode || 'melee'; if (Number.isFinite(p.x)) a.aim = { x: p.x, y: p.y }; a.recUntil = GT + (p.dur || .6) + 2;
    if (s0 !== 'tele') try { ecoAlertSound(a, t); monSound(a, s0); } catch (e) { }   // the game's wind-up cue (a boss's slam has its own, MP-05-09)
    return; }
  /* MP-05-09, the dungeon bosses (game.js monStrike): the slam's ring, a bolt's flight, a dodged bolt, a ward that re-forms */
  if (p.k === 'blast' && a) { a.state = 'rec'; a.st = GT; a.impactT = GT; a.recUntil = GT + ((MON[a.type] && MON[a.type].rec) || 1); if (!VFX.slam(a, p.r || 2)) FX.push({ k: 'boom', x: a.x, y: a.y, r: p.r || 2, t0: GT, dur: .5 }); try { sndAt('combat.blast', a); } catch (e) { } return; }
  if (p.k === 'bolt' && a) { a.state = 'rec'; a.st = GT; a.impactT = GT; a.recUntil = GT + ((MON[a.type] && MON[a.type].rec) || 1); EFX.push({ k: 'proj', x: a.x, y: a.y, tx: p.x, ty: p.y, t0: GT, t1: GT + (p.flight || .5), col: MON[a.type] && MON[a.type].boss ? '#ffd070' : '#ff8a30', big: 1, at: GT + 99, fn: () => { } }); return; }
  if (p.k === 'dodged') { floater(p.x, p.y, 'dodged', '#c8c8c8'); return; }
  if (p.k === 'spell' && p.ph) { owSpell(p); return; }   // MP-05-06: your own spell's progress
  if (p.k === 'status') { owStatus(p); return; }   // MP-05-06b: your stats under a boon or hex, and your ward
  if (p.k === 'cast' || p.k === 'fizzle' || p.k === 'missile' || p.k === 'mend' || p.k === 'spell') { owMagicEvent(p, a, t); return; }
  /* MP-05-02c: applying poison (your own work) and a loaded blade poisoning a creature (magic.js applyPoison's word) */
  if (p.k === 'coat') return owCoatNews(p);
  if (p.k === 'bodies') { const first = !W.bodies; W.bodies = (Array.isArray(p.l) ? p.l : []).filter(b => Array.isArray(b) && b.every(Number.isFinite)).map(b => ({ x: b[0], y: b[1], until: GT + b[2] })); if (first && !P.ghost) { const t = owBodyLine(''); if (t) log(t, '#ffe08a'); } return; }
  if (p.k === 'party' || p.k === 'pinvite' || p.k === 'pstat') return owPartyNews(p);   // MP-08b
  if (p.k === 'guild' || p.k === 'ginvite' || p.k === 'gdir' || p.k === 'gtag') return owGuildNews(p, t);   // MP-08c
  if (p.k === 'banner') return owBannerNews(p);   // BW-03
  if (p.k === 'standards') return owStdNews(p);   // BW-06: where the town standards are
  if (p.k === 'btrap') {   // BW-08b: a side trap goes off where everyone near can see it
    const at = { x: p.x, y: p.y }; try { sndAt('trap.spring', at); } catch (e) { }
    if (p.kind === 'explosion') FX.push({ k: 'boom', x: at.x, y: at.y, r: p.r || .8, t0: GT, dur: .5 });
    WFX.trap(p.kind === 'gas' ? 'gas' : p.kind === 'explosion' ? 'fire' : 'teeth', at.x, at.y); return;
  }
  if (p.k === 'btraps') return owTrapNews(p);   // BW-08b: the side traps this character can see
  if (p.k === 'board' || p.k === 'escort') return owBoardNews(p);   // UOR-9b / UOR-1d
  if (p.k === 'contract') { if (p.msg) log(p.msg, '#ffe08a'); if (PANEL === 'board' && BDS.at) owSend('board', { op: 'read', at: BDS.at }); return; }   // SBX-4: a lapse, a bounty earned, a job done, a hunt kill
  if (p.k === 'guide') return owGuideNews(p);   // UOR-9c: Greenhand guides
  if (p.k === 'help') return owHelpNews(p);   // MP-08d: your help page and the journey to town
  if (p.k === 'ignore') { ONW.ignores = owIgnoreList(p.list); if (p.msg) log(p.msg, '#9fd0ff'); if (PANEL === 'menu') renderPanel(true); return; }   // MP-08a
  if (p.k === 'meditate' || p.k === 'learned') return owMedNews(p);   // MP-05-06b: your trance, a scroll learned
  if (p.k === 'heavy') { log(String(p.msg || ''), '#ffb070'); return; }   // FMR-007: Strength fell and the server put a piece away (offline: strDropped)
  if (p.k === 'disguise') { log(String(p.msg || ''), p.ph === 'on' || p.ph === 'off' || p.ph === 'time' ? '#c8e0ff' : '#ffb070'); if (p.ph === 'on' && P) FX.push({ k: 'puff', x: P.x, y: P.y, t0: GT, dur: .6 }); try { if (PANEL) renderPanel(); } catch (e) { } return; }   // SBX-6: a disguise put on or lost (the status carries the face)
  if (p.k === 'bless') { log(String(p.msg || ''), '#c79bff'); try { snd('ui.page'); if (PANEL === 'bless') closePanel(); else if (PANEL) renderPanel(); } catch (e) { } return; }   // the clothing bless deed (SF.BLESS)
  if (p.k === 'dye' || p.k === 'book' || p.k === 'keg') { log(String(p.msg || ''), '#ffe08a'); try { snd('ui.page'); if (PANEL) renderPanel(); } catch (e) { } return; }   // UOR-1c / UOR-9b: a dye tub or a book changed
  if (p.k === 'tome') { log(String(p.msg || ''), '#ffe08a'); try { snd('ui.page'); if (PANEL) renderPanel(); } catch (e) { } return; }   // UOR-1b: a rune tome changed
  if (p.k === 'venom' && t) { t.poison = { tier: p.tier }; floater(t.x, t.y, 'poisoned', '#5bd65b'); return; }
  /* MP-05-03: bandages, potions, food and poison */
  if (p.k === 'use') return owUseNews(p, a, t);
  if (p.k === 'heal' && t) { if (me && Number.isFinite(p.hp)) P.hp = p.hp; else if ((t.kind === 'pet' || t.kind === 'mon') && Number.isFinite(p.hp)) t.hp = p.hp;   /* MP-05-07b: a pet treated */ floater(t.x, t.y, '+' + p.amt, '#7ee08a'); FX.push({ k: 'heal', x: t.x, y: t.y, t0: GT, dur: .8 }); refreshHud(); return; }
  if (p.k === 'flask' && a) { EFX.push({ k: 'flask', sx: a.x, sy: a.y, x: p.x, y: p.y, r: p.r || 2.4, t0: GT, until: GT + (p.fuse || 1.3) + .5 }); return; }   // MP-05-03b: a cinder flask in the air (game.js throwFlask)
  if (p.k === 'boom') { FX.push({ k: 'boom', x: p.x, y: p.y, r: p.r || 2.4, t0: GT, dur: .5 }); try { sndAt('combat.blast', { x: p.x, y: p.y }); } catch (e) { } return; }
  if (p.k === 'cured' && t) { if (me) { P.poison = null; refreshHud(); } floater(t.x, t.y, 'cured', '#7ee08a'); return; }
  if (p.k === 'poison' && t) { try { VFX.hit(t, null, 'poison'); } catch (e) { } if (me) { P.hp = p.hp; refreshHud(); } floater(t.x, t.y, '-' + p.dmg, '#7be07b'); return; }
  if (p.k === 'ward' && a) { a.ward = p.ward; say(a, '*ward*'); try { sndAt('magic.ward', a, { gain: .6 }); } catch (e) { } return; }
  /* MP-05-02: a weapon proc fired (the game's own small overhead word, journal line and sound, game.js procFeedback), and the
     secondary damage procs deal (Double Strike, Cleave, Riposte, bleeding) */
  if (p.k === 'proc') { owProc(p, a, t, me); return; }
  if (p.k === 'cry') { if (a && typeof p.say === 'string') say(a, p.say.slice(0, 60)); return; }   // 2026-12-24: a badly hurt creature runs to fetch help (shared/movement.js FETCH)
  if (p.k === 'unbind') { if (t) { t.rooted = 0; t.pinHold = 0; floater(t.x, t.y, 'free', '#5fe0d0'); } return; }   // QA III #506: a wound broke the bind (the server's bindBreak)
  if (p.k === 'wound') { if (!t) return; if (p.why !== 'poison' && p.dmg > 0) try { VFX.hit(t, a, 'bleed'); } catch (e) { } if (t.kind === 'mon') { if (p.hp !== undefined) t.hp = p.hp; if (p.max) t.max = p.max; t.hitT = GT; if (p.ward) floater(t.x, t.y - .4, 'ward ' + p.ward, '#e8d090'); floater(t.x, t.y, String(p.dmg), p.why === 'bleed' ? '#e06060' : p.why === 'poison' ? '#7be07b' : '#ffd27a'); if (mine) t.nameUntil = GT + 3; } else { t.hitT = GT; floater(t.x, t.y, String(p.dmg), p.why === 'bleed' ? '#e06060' : '#ffd27a'); if (me && p.why === 'bleed') log(`You bleed for ${p.dmg}.`, '#e06060', 'combat'); } return; }   // the PvP law, part 3b: a character bleeding from another's blade
  if (p.k === 'hit' || p.k === 'miss' || p.k === 'parry' || p.k === 'whiff') {
    if (a && (a.kind === 'mon' || a.kind === 'pet')) { a.state = 'rec'; a.st = GT; a.impactT = GT; a.recUntil = GT + ((MON[a.type] && MON[a.type].rec) || 1); }
    else if (mine) { try { playOnce((p.w || 'Unarmed') + '_Attack', 0); P.lunge = .001; P.drawn = true; P.lastCombat = GT; SF.swingSpend(P.sw, GT); { const w = wDef(); if (p.k === 'miss' && w.inn && w.inn.missRecover) P.sw.t -= swingDelayOf(P, w) * w.inn.missRecover; }   /* the katana's miss recovery, as the server */ snd('swing.' + String(p.w || 'Unarmed').toLowerCase(), { key: 'P' }); } catch (e) { } }
    else if (a) a.lunge = .001;
    if (t && a) try { VFX.swing(a, t, p.w || ''); if (p.k === 'miss') FEEL.miss(a, t); } catch (e) { }
    try { onlineBlowSound(p, a, t); } catch (e) { }
    if (p.k === 'whiff' || !t) return;
    if (p.k === 'parry' || (p.k === 'hit' && p.dmg > 0)) try { VFX.hit(t, a, p.spell || p.why ? 'spell' : 'phys', { blocked: p.k === 'parry', ranged: !!p.ranged || p.w === 'Bow' || p.w === 'Crossbow', w: { fam: p.w || '' } }, p.hp !== undefined && p.hp <= 0); } catch (e) { }   // sparks and blood (src/spellfx.js), as hitSound does offline
    if (t.kind === 'mon' || t.kind === 'pet') { if (p.hp !== undefined) t.hp = p.hp; if (p.max) t.max = p.max; if (p.ward) floater(t.x, t.y - .4, 'ward ' + p.ward, '#e8d090'); if (p.k === 'hit') { t.hitT = GT; floater(t.x, t.y, String(p.dmg), '#ffd27a'); } else floater(t.x, t.y, 'miss', '#c8c8c8'); if (mine) t.nameUntil = GT + 3; }
    else if (me) { P.lastCombat = GT; if (p.spell && p.k === 'hit') log(`${TheN(a && a.name || 'creature')}'s spell strikes you: ${p.dmg}${p.resisted ? ' (resisted)' : ''}.`, '#ff9a8a', 'combat'); if (p.resisted) floater(P.x, P.y - .4, 'resisted', '#c8a0ff'); if (p.absorbed) { floater(P.x, P.y - .4, 'absorbed ' + p.absorbed, '#e8c070'); if (!(p.dmg > 0)) { try { wardSound(P); } catch (e) { } refreshHud(); return; } }   /* MP-05-06b: Rebounding Armor soaked the blow */ if (p.k === 'hit' && p.dmg > 0) { P.hp = p.hp; floater(P.x, P.y, '-' + p.dmg, '#ff6a5a'); try { hurtVoice(.8); } catch (e) { } } else floater(P.x, P.y, p.k === 'parry' ? 'parry' : 'dodge', p.k === 'parry' ? '#cfe8ff' : '#c8c8c8'); owWarDefend(a); refreshHud(); }
    else if (t.folk) { if (p.hp !== undefined) t.hp = p.hp; if (p.max) t.max = p.max; t.hitT = GT; floater(t.x, t.y, p.k === 'hit' ? String(p.dmg) : 'miss', p.k === 'hit' ? '#ffd27a' : '#c8c8c8'); if (mine) t.nameUntil = GT + 3; }   // MP-04-01c: Tobin or Hale struck
    else if (p.k === 'hit') floater(t.x, t.y, '-' + p.dmg, '#ff9a8a');
    return;
  }
  if (p.k === 'death') {
    if (t) try { VFX.fell({ x: t.x, y: t.y, mon: t.type && MON[t.type] ? t.type : null, mine: me }, t.kind !== 'mon' && t.kind !== 'pet'); } catch (e) { }
    if (t && t.kind === 'mon' && t.actorId) W.fell = (W.fell || []).concat({ kind: 'mon', type: t.type, actorId: t.actorId, x: t.x, y: t.y }).slice(-8);   // owFell
    if (me) { if (P.lootOpen || P.talkTo || PANEL === 'loot') { closePanel(); P.lootOpen = null; P.talkTo = null; W.counter = null; }   // the dead loot and deal with nobody: the window lay over the ghost's own message
      P.hp = 0; P.ghost = true; P.prep = P.held = null; P.poison = null; P.armed = false; P.war = false; P.sel = null; P.ghostAt = GT; W.ctx = Object.assign(SF_MOVEMENT.ctxFor(SF, P), { ghost: true }); log(`${p.bp ? 'You have been slain by ' + p.by : 'You have died' + diedTo(p.by)}. ${p.gh ? SF_GREENHAND.LINES.death : p.kept ? 'Your belongings stay with you on this protected ground.' : 'Your tradeable belongings stay on your body' + (p.left ? ' for ' + Math.round(p.left / 60) + ' minutes' : '') + '.'} Walk to a shrine or healer to be restored, or use Return to shrine.`, '#ff6a5a'); try { snd('player.death'); } catch (e) { } owBar(); refreshHud(); }
    else if (t && t.kind === 'pet') t.hp = 0;   // MP-05-07: the owner hears it as combat { k: 'pet', ph: 'died' }
    else if (t && t.kind === 'mon') { t.hp = 0; try { deathSound(t); } catch (e) { } if (p.by === W.nid) { log('You have slain ' + theN(t.name || p.name) + '.', '#ffe08a'); if (P.sel === t) P.sel = null; P.armed = false; } }
    else if (t) { if (t.kind === 'remote') t.ghost = true; if (P.sel === t) { P.sel = null; P.armed = false; } log(`${p.name || t.name} ${p.bp ? 'has been slain by ' + p.by : 'has died' + diedTo(p.by, true)}.`, '#ffb070'); }
    return;
  }
  if (p.k === 'look' && t && t !== P && t.kind === 'remote') { if (p.equip) t.equip = Object.assign(emptyEquip(), p.equip); if (typeof p.name === 'string') t.name = p.name; if (typeof p.title === 'string') t.title = p.title; if (p.form !== undefined) t.form = OW_FORM(p.form); if (p.look && typeof p.look === 'object') t.look = SF.CREATION.normalizeLook(p.look); return; }   // MP-05-06b: a borrowed name or shape (Veiled Identity, Borrowed Form) begins or ends
  if (p.k === 'look') return;   // your own: the status carries it
  if (p.k === 'kit') return kitNews(p);   // gear sets and restocking (src/loadout.js)
  if (p.k === 'rewear') { if (p.n > 0) { log(SF.EQ.rewearLine(p.n, p.id), '#ffe08a'); try { snd('item.equip'); } catch (e) { } } if (typeof p.why === 'string') log(p.why, '#ffb070'); return; }   // gear back on after death: taken from your own body
  if (p.k === 'broke' && me) { log((SF.ITEMS[p.itemDef] ? SF.ITEMS[p.itemDef].n : 'An item') + ' breaks!', '#ff6a5a'); return; }
  if (p.k === 'shot' && a) { if (mine) { try { playOnce('Bow_Attack', 0); P.drawn = true; P.lastCombat = GT; SF.swingSpend(P.sw, GT); snd('bow.release', { key: 'P' }); } catch (e) { } } if (t) { const o = VFX.shot(a, t.x, t.y, p.ammo === 'bolt' || p.w === 'Crossbow') || a; EFX.push(VFX.track({ k: 'proj', x: o.x, y: o.y, tx: t.x, ty: t.y, t0: GT, t1: GT + (p.flight || 1), col: '#e8dcc0', arrow: p.ammo === 'bolt' || p.w === 'Crossbow' ? 'bolt' : 'arrow', z0: 52, tz: VFX.ctrZ(t), at: GT + 99, fn: () => { } })); } return; }
  if ((p.k === 'wide' || p.k === 'blocked') && t) { floater(t.x, t.y, p.k, '#c8c8c8'); return; }
  if (p.k === 'soulbound') {   // the shrine 'Return to shrine' leads to from now on
    const s = SHRINES.find(z => z.id === p.shrine); if (!s) return; P.bound = s.id; if (ON.lobby && ON.lobby.ch) ON.lobby.ch.boundShrine = s.id; log('Your soul is bound to the ' + s.n + '.', '#ffe08a'); return;
  }
  if (p.k === 'res' && t && t !== P) { if (t.kind === 'remote') t.ghost = false; log(`${p.name || t.name} is restored to life${p.by ? ' by ' + p.by : ''}.`, '#ffe08a'); }
}
function owProc(p, a, t, me) {
  const def = SF.PROC.DEFS[p.id]; if (!def || !t) return; let extra = '';
  if (p.resisted || p.immune) floater(t.x, t.y - .3, p.immune ? 'immune' : 'resisted', '#c8c8c8');
  if (p.dur > 0 && p.id === 'paralyzing') { t.rooted = GT + p.dur; t.pinHold = GT + p.dur; }   // drawn held in place; your own steps stop (onlineStep)
  if (p.dur > 0 && p.id === 'hamstring') t.slowUntil = GT + p.dur;
  if (p.dmg > 0) extra = p.id === 'staminadrain' ? p.dmg + ' stamina' : p.id === 'riposte' ? p.dmg + ' damage' : p.dmg + ' more';
  if (p.foes) extra = p.foes + (p.foes > 1 ? ' more foes' : ' more foe');
  try { procFeedback(a || t, t, def, extra); } catch (e) { }
  if (me && p.id === 'paralyzing' && p.dur > 0) log('You are held in place!', '#ffb07a', 'combat');
}
function owGain(p) {
  const k = p.skill;
  if (p.lesson && P.skills[k] && Number.isFinite(p.value)) {   // a lesson bought at a counter (Server Trainers v1): told like game.js ACT.train
    const L = p.lesson, e = P.talkTo; P.skills[k].v = p.value;
    if (e && e.keeper) say(e, L.full ? 'That is all I can teach thee.' : 'Practise what I have shown thee.');
    log(`${String(L.keeper || 'Your teacher').split(',')[0]} teaches you ${SF.SKILL[k].n}: ${f1(L.from)} → ${f1(p.value)} for ${L.price} gold.`, '#7fd4ff'); try { snd('loot.coin'); } catch (x) { }
    if (PANEL) renderPanel(); return;
  } if (P.skills[k] && Number.isFinite(p.value) && !p.stat) { const d = p.value - P.skills[k].v; P.skills[k].v = p.value; if (d > 0) { log(`${SF.SKILL[k].n} +${f1(d)} (${f1(p.value)})`, '#7fd4ff', 'skill'); if (skillTen(p.value - d, p.value)) { try { snd('skill.gain'); } catch (e) { } } } else if (d < 0) log(`${SF.SKILL[k].n} −${f1(-d)} (${f1(p.value)})${P.skills[k].lock === 'lower' ? ': it is set to Lower' : ''}.`, '#a8a8a8', 'skill'); }
  if (p.stat && Number.isFinite(p.statValue)) { const fell = p.statValue < P[p.stat]; P[p.stat] = p.statValue; log(`Your ${STAT_NAME[p.stat]} ${fell ? 'falls' : 'rises'} to ${p.statValue}.`, '#ffe08a', 'skill'); ONW.ctx = Object.assign(SF_MOVEMENT.ctxFor(SF, P), { ghost: P.ghost }); refreshHud(); }
}
/* ---------- online magic (MP-05-06): the server prepares, holds and releases; the client shows it and asks ----------
   The spellbook panel, the held sign, the Cancel button and the targeting are the game's own (src/magic.js); castSlot,
   cancelCast and a release go to the server here instead. P.prep / P.held mirror what the server says, so the game draws them. */
const OW_MAGIC_ACTS = new Set(['mtab', 'mdet', 'mcast', 'mread', 'mcancel']);
const OW_FORM = f => typeof f === 'string' && SF.MAGERY.FORMS.includes(f) ? f : null;   // MP-05-06b: Borrowed Form's shapes (drawForm draws them)
const OW_MCOL = { 'magery.05': '#ffd27a', 'magery.18': '#ff7a30', 'magery.42': '#5fe0d0', 'magery.30': '#e0f0ff', 'magery.37': '#c080ff' };
function owCast(id, opt) {
  if (!ONW || !ONW.magic) { log('Magic is not online on this server.', '#ffb070'); return; }
  id = SF.MAGERY.translate(id); const sp = SF.SPELL[id]; if (!sp || sp.legacy) return log('That spell is not in any book.', '#ffb070');
  if (P.ghost) return log('Ghosts cannot cast.');
  if (P.held && P.held.sp.id === id) return owReleaseSel();
  if (P.prep) return log('You are already preparing a spell.');
  if (opt && opt.wand) { const it = SF.MAGIC_LOOT.find(P, +opt.wand), why = SF.MAGIC_LOOT.useRefusal(P, it); if (why) return log(why, '#ffb070'); if (!it.sid) return log('That item is not known to the server yet.', '#ffb070'); return owSend('cast', { op: 'prep', spell: id, wand: it.sid }); }   // UOR-7: a wand's or a worn charm's charge
  owSend('cast', Object.assign({ op: 'prep', spell: id }, opt && opt.scroll ? { scroll: true } : {}));
}
/* the Cancel button, and Escape: a spell or a trance first, then the work the server is timing, then an aim or a target being
   chosen, then an armed attack (as offline: ACT.cancel) */
const OW_TASK_STOP = { gather: 'gather', survey: 'gather', owcarve: 'gather', owkindling: 'gather', craft: 'craft', repair: 'craft', tame: 'pet', vet: 'pet', owrevive: 'pet', owpick: 'chest', owlock: 'lock', owhide: 'hide', owsteal: 'thief' };
function owCancel() {
  if (P.prep || P.held || P.meditating) { owCancelCast(); return true; }
  if (P.task && OW_TASK_STOP[P.task.kind]) { owSend(OW_TASK_STOP[P.task.kind], { op: 'stop' }); return true; }
  if (AIM || PICKT) { ACT.cancel(); return true; }
  if (P.armed) { owToggleArm(); return true; }   // the swings stop, on the server too
  return false;
}
function owCancelCast() { if (P.prep || P.held || P.meditating) owSend('cast', { op: 'cancel' }); }   // MP-05-06b: Escape ends a trance too
/* MP-05-06b (server/src/world/meditation.ts): Meditate from a hotbar slot, the Abilities page or the Skills page is the server's
   (game.js meditate's rules and check); the trance shows as the game's own 'meditating' chip. Learn on a scroll (magic.js mlearn)
   sends that scroll; the book comes back with the inventory. */
function owMeditate() { if (P.ghost) return log('Ghosts cannot meditate.', '#ffb070'); owSend('cast', { op: 'meditate' }); }
function owLearn(spellId) {
  const sp = MG.SPELL[spellId], it = sp && P.pack.items.find(i => i.id === sp.scroll && i.sid);
  if (!it) return log('You have no scroll of that spell.', '#ffb070');
  owSend('item', { op: 'learn', item: it.sid });
}
function owMedNews(p) {
  if (p.k === 'learned') { log(p.msg, '#7ee08a'); try { if (PANEL) renderPanel(); } catch (e) { } return; }
  if (p.ph === 'begin') P.meditating = { t0: GT, gained: 0 };
  else if (p.ph === 'stop') { if (!P.meditating) return; P.meditating = null; }
  if (p.msg) log(p.msg, p.ph === 'begin' ? '#9fd0ff' : p.ph === 'fail' ? '#a8a8a8' : p.msg === 'You are at peace.' ? '#c8c8c8' : '#ffb070');
  refreshHud();
}
/* MP-05-06b, the travel spells (server/src/world/travel.ts). The game's own rune panels (src/magic.js runePanel / markPanel) list the
   runes; Use / Mark / Overwrite name the rune by its server id (owRuneAct). A marked rune asks before Mark Rune overwrites it. The
   mark's label is the game's own name of the place (ZONE_NAME of zoneAt); the server keeps it as the rune's name. Blink Step aims
   like a ground spell offline (AIM with its range ring) and sends the point. */
const owPlaceName = (x, y) => (ZONE_NAME[zoneAt(Math.floor(x), Math.floor(y))] || 'the open marsh').slice(0, 48);
function owMarkName(pt) { const it = pt && P.pack.items.find(i => i.id === 'rune' && i.mark && Math.abs(i.mark.x - pt[0]) < .01 && Math.abs(i.mark.y - pt[1]) < .01); return it ? it.mark.name : 'the marked place'; }
function owTravelPhase(p, sp) {
  if (!sp || !(sp.tgt === 'rune' || OW_POINT_TGT.has(sp.tgt))) return false;
  if (p.ph !== 'prep' && p.ph !== 'held') { if (AIM && AIM.kind === 'blink') AIM = null; closeMagicPanel(); return false; }   // released, faded, let go: the panel and the aim go
  if (p.ph !== 'held') return false;
  P.prep = null; P.held = { sp, t0: GT, until: GT + (p.hold || SF.MAGERY.HOLD), online: true }; try { snd('magic.prepare', { key: 'P' }); } catch (e) { }
  if (sp.tgt === 'rune') { openPanel('mrunes'); log(`${sp.n} is held for ${p.hold || SF.MAGERY.HOLD} s. Choose a rune; ${mgLetGo()}.`, '#ffe08a'); return true; }
  AIM = { kind: 'blink', r: .6, range: sp.range || SF.SPELL_RANGE, fn: pt => { if (!P.held || P.held.sp !== sp) { AIM = null; return; } owSend('cast', { op: 'release', x: Math.round(pt.x * 100) / 100, y: Math.round(pt.y * 100) / 100 }); } };
  log(`${sp.n} is held for ${p.hold || SF.MAGERY.HOLD} s. Tap ${sp.tgt === 'field' ? 'a field segment or a gate mouth' : sp.tgt === 'adjacent' ? 'free ground next to you' : 'open ground'} within ${AIM.range} m; ${mgLetGo()}.`, '#ffe08a'); return true;
}
/* MP-05-06b, the fields (server/src/world/fields.ts): the walls aim at the ground like Blink Step, Dispel Field at a segment or a gate
   mouth. A wall is the realm's: the server tells everyone in it (field { id, sid, kind, segs: [[x, y, i], …], ttl, by }), and the
   welcome and a resync carry the standing ones. They live in the game's own FIELDS (src/magic.js), so the game draws them and its
   canStand and los respect them; the solid ones also go into the prediction's world (SF_COLLISION.setFields), so the client walks
   against the same stone the server does. Damage, poison and binds are the server's (fieldhit); the game's fieldTick never runs online. */
const OW_POINT_TGT = new Set(['ground', 'field', 'adjacent']);   // MP-05-06b: 'adjacent', the controlled summons (2 m)
function owRefield(world) { if (world) SF_COLLISION.setFields(world, FIELDS.filter(f => f.ow && f.until > GT && (f.kind === 'stone' || f.kind === 'aether')).map(f => [f.x, f.y, f.kind === 'stone' ? 1 : 0])); }
function owFieldAdd(p) {
  if (!p || !Number.isSafeInteger(p.id) || !Array.isArray(p.segs) || FIELDS.some(f => f.ow === p.id)) return false;
  const until = GT + Math.max(0, +p.ttl || 0), kind = String(p.kind);
  for (const s of p.segs) if (Array.isArray(s) && Number.isInteger(s[0]) && Number.isInteger(s[1])) FIELDS.push({ ow: p.id, cid: 'ow' + p.id, sid: p.sid, kind, x: s[0], y: s[1], i: s[2] | 0, until, M: 0, E: 0, src: null, occ: new Map() });
  return true;
}
function owFields(world, list) { if (!Array.isArray(list)) return; for (let i = FIELDS.length - 1; i >= 0; i--) if (FIELDS[i].ow) FIELDS.splice(i, 1); for (const f of list) owFieldAdd(f); owRefield(world); }
function owFieldsExpire() { let gone = false; for (let i = FIELDS.length - 1; i >= 0; i--) if (FIELDS[i].ow && FIELDS[i].until <= GT) { FIELDS.splice(i, 1); gone = true; } if (gone) owRefield(ONW.world); }
function owFieldEvent(p, a, t, me) {
  const mine = a === P || owEnt(p.by) === P;
  if (p.k === 'field') {
    if (!owFieldAdd(p)) return; owRefield(ONW.world); const sp = SF.SPELL[p.sid];
    for (const s of p.segs) FX.push({ k: 'puff', x: s[0] + .5, y: s[1] + .5, t0: GT, dur: .5 });
    if (owEnt(p.by) === P && sp) { log(`${sp.n}: ${p.segs.length} segment${p.segs.length > 1 ? 's' : ''} for ${Math.round(+p.ttl || 0)} s.`, '#c8a0ff'); }
    if (sp && p.segs[0] && Math.hypot(p.segs[0][0] - P.x, p.segs[0][1] - P.y) < 24) try { spellSnd(sp, { x: p.segs[0][0] + .5, y: p.segs[0][1] + .5 }); } catch (e) { }   // everyone near hears the wall rise, not only its caster
    return;
  }
  if (p.k === 'unfield') {
    const i = FIELDS.findIndex(f => f.ow === p.id && f.x === p.x && f.y === p.y); if (i >= 0) { FIELDS.splice(i, 1); owRefield(ONW.world); }
    FX.push({ k: 'puff', x: p.x + .5, y: p.y + .5, t0: GT, dur: .5 }); if (mine) log('One segment of the field unravels.', '#e0e0ff'); return;
  }
  if (p.k === 'gateshut') { const g = GATES.find(x => x.sid === p.id); if (g && (p.m === 'a' || p.m === 'b')) g[p.m].closed = true; if (mine) log('That gate mouth closes to new arrivals.', '#e0e0ff'); return; }
  if (!t) return;   // fieldhit: what a wall did to someone standing in it
  if (p.dmg > 0) floater(t.x, t.y, String(p.dmg), '#ff9a40');
  if (p.poison > 0) floater(t.x, t.y, 'poisoned', '#7be07b'); else if (p.kind === 'venom') floater(t.x, t.y, 'resisted', '#c8c8c8');
  if (p.bound > 0) { t.rooted = GT + p.bound; t.pinHold = GT + p.bound; floater(t.x, t.y, 'bound', '#5fe0d0'); if (me) log('The wall of paralysis holds you fast!', '#5fe0d0'); }
  if (me && p.dmg > 0) log(`The flames burn you for ${p.dmg}${p.resisted ? ' (resisted)' : ''}.`, '#ff9a40', 'combat');
}
function owRuneAct(a, d) {
  if (!P.held) return; const sp = P.held.sp;
  if (d.e !== undefined) {   // UOR-1b: a place in a rune tome
    const t = tomeOf(d.u); if (!t || !t.sid) return log('Choose one of your runes.', '#ffb070');   // SBX-2: or a house's rune library
    if (sp.effect === 'travel_preparation') return log('Mark a rune, then put it into your tome.', '#ffb070');
    if (!SF.MAGERY.tomeEntry(t, +d.e)) return log('Choose one of the runes in the tome.', '#ffb070');
    const lib = isLib(t) ? LIB.at.get(t) : null;
    return owSend('cast', lib ? { op: 'release', rune: t.sid, entry: +d.e, house: lib.house } : { op: 'release', rune: t.sid, entry: +d.e });
  }
  const it = P.pack.items.find(i => i.uid === +d.u && i.id === 'rune') || shipKeysHeld().find(i => i.uid === +d.u);
  if (!it || !it.sid) return log('Choose one of your runes.', '#ffb070');
  if (it.id !== 'rune') return owSend('cast', { op: 'release', rune: it.sid });   // a ship's key: Recall to her deck
  if (sp.effect === 'travel_preparation') {
    if (a === 'mrune' && it.mark) { PANEL_MARK = { uid: it.uid }; openPanel('mmark'); return; }   // the game's 'Overwrite mark?' panel
    return owSend('cast', { op: 'release', rune: it.sid, name: owPlaceName(P.x, P.y) });
  }
  if (!it.mark) return log('That rune is blank. Mark it first.', '#ffb070');
  owSend('cast', { op: 'release', rune: it.sid });
}
/* UOR-1c / UOR-9b, dye tubs and books (src/dyebooks-ui.js): the same buttons, sent to the server as item ops; it cleans the text, decides
   every dye and signature and answers with the inventory and combat { k: 'dye' | 'book', op, msg } */
/* CRAFT-09, potion kegs (src/alchemy-ui.js): pouring and drawing are item ops; the server answers with the inventory and combat { k: 'keg' } */
const OW_KEG_ACTS = new Set(['kfill', 'kdraw']);
function owKegAct(a, d) {
  const keg = owSidOf(d.u); if (!keg) return log('Your potion keg is not in your pack.', '#ffb070');
  if (a === 'kfill') { const it = owSidOf(d.p); return void (it ? owItemCmd('kegfill', { item: it, into: keg }) : log('That is not in your pack.', '#ffb070')); }
  owItemCmd('kegdraw', { item: keg, qty: Math.max(1, Math.min(100, +d.q || 1)) });
}
const OW_DYEBOOK_ACTS = new Set(['dpour', 'ddye', 'dwash', 'bsave', 'btitle', 'bsign', 'blessdo']);
function owDyeBookAct(a, d) {
  const val = id => { const el = document.getElementById(id); return el ? String(el.value).slice(0, 2000) : ''; };
  if (a === 'dpour' || a === 'ddye') { const tub = owSidOf(d.u), it = owSidOf(a === 'dpour' ? d.p : d.t); if (!tub || !it) return log('That is not in your pack.', '#ffb070'); return void owItemCmd(a === 'dpour' ? 'dyepour' : 'dye', { item: it, into: tub }); }
  if (a === 'blessdo') { if (!blessSure(d)) return; const deed = owSidOf(d.u), it = owSidOf(d.t); if (!deed || !it) return log('That is not in your pack.', '#ffb070'); return void owItemCmd('bless', { item: deed, into: it }); }
  if (a === 'dwash') { const it = owSidOf(d.t); return void (it && owItemCmd('undye', { item: it })); }
  const b = P.pack.items.find(i => i.uid === BK.uid && i.id === 'book'), sid = b && b.sid; if (!sid) return log('Your book is not in your pack.', '#ffb070');
  if (a === 'btitle') return void owItemCmd('booktitle', { item: sid, text: val('booktitle') });
  /* the typed text stays a draft until the server has written the page (bookPanel drops it then), so a refusal or a dropped line loses nothing */
  if (a === 'bsave') { bookStash(); return void owItemCmd('bookwrite', { item: sid, page: BK.page, text: val('bookpage') }); }
  if (a === 'bsign') {
    const un = bookUnsaved(b); for (const [i, t] of un.pages) owItemCmd('bookwrite', { item: sid, page: i, text: String(t).slice(0, 2000) });
    if (un.title !== null) owItemCmd('booktitle', { item: sid, text: un.title.slice(0, 2000) });
    owItemCmd('booksign', { item: sid });
  }
}
/* UOR-1b, rune tomes: putting runes in, taking one out and binding Recall scrolls are item commands; a charge is a Recall
   preparation the server spends from the tome (cast { op: 'prep', spell, tome, entry }) */
const OW_TOME_ACTS = new Set(['mtomeadd', 'mtomeout', 'mtomecharge', 'mtomego']);
function owTomeAct(a, d) {
  if (P.ghost) return log('Ghosts cannot handle items.', '#ffb070');
  const t = tomeOf(d.u); if (!t || !t.sid) return log('Your rune tome is not in your pack.', '#ffb070');
  const lib = isLib(t) ? LIB.at.get(t) : null;   // SBX-2: a house's rune library: bind scrolls into it (house op) or spend its charge
  if (lib && a === 'mtomecharge') return void hsSend('house', { op: 'bind', id: lib.house, item: t.sid });
  if (lib && a === 'mtomego') { if (!ONW.magic) return log('Magic is not online on this server.', '#ffb070'); closePanel(); return owSend('cast', { op: 'prep', spell: SF.MAGERY.TOME.RECALL, tome: t.sid, entry: +d.e, house: lib.house }); }
  if (lib) return log('Ask the owner to release the library first.', '#ffb070');
  if (a === 'mtomeadd') { const L = P.pack.items.filter(i => i.id === 'rune' && i.mark && i.sid).slice(0, SF.MAGERY.TOME.RUNES - SF.MAGERY.tomeRunes(t).length); if (!L.length) return log('Only a marked rune goes into the tome.', '#ffb070'); for (const r of L) owItemCmd('tomeadd', { item: r.sid, into: t.sid }); return; }
  if (a === 'mtomeout') return owItemCmd('tomeout', { item: t.sid, entry: +d.e });
  if (a === 'mtomecharge') return owItemCmd('tomecharge', { item: t.sid });
  if (a === 'mtomego') { if (!ONW.magic) return log('Magic is not online on this server.', '#ffb070'); closePanel(); return owSend('cast', { op: 'prep', spell: SF.MAGERY.TOME.RECALL, tome: t.sid, entry: +d.e }); }
}
/* MP-05-06b, Rune Gate: the realm's gates are the server's. They live in the game's own GATES (src/magic.js), so the game draws them
   and its gateTick asks "Step through?" in a mouth; Step through sends gate { id } (owStepGate) and the server moves the traveller. */
function owGateAdd(g) {
  if (!g || !Number.isSafeInteger(g.id) || !Array.isArray(g.a) || !Array.isArray(g.b)) return null; if (GATES.some(x => x.sid === g.id)) return null;
  const o = { id: 'ow' + g.id, sid: g.id, a: { x: g.a[0], y: g.a[1], closed: Array.isArray(g.shut) && g.shut.includes('a') }, b: { x: g.b[0], y: g.b[1], closed: Array.isArray(g.shut) && g.shut.includes('b') }, until: GT + Math.max(0, +g.ttl || 0) }; GATES.push(o); return o;
}
function owGates(list) { if (!Array.isArray(list)) return; for (let i = GATES.length - 1; i >= 0; i--) if (GATES[i].sid) GATES.splice(i, 1); for (const g of list) owGateAdd(g); }
function owGateOpen(p) {
  const o = owGateAdd(p); if (!o) return;
  if (p.by === ONW.nid) { const near = m => m && Math.abs(m.x - o.b.x) < .01 && Math.abs(m.y - o.b.y) < .01, it = P.pack.items.find(i => i.id === 'rune' && near(i.mark)), te = !it && P.pack.items.filter(i => i.id === 'rune_tome').flatMap(t => SF.MAGERY.tomeRunes(t)).find(near); log('A gate opens to ' + (it ? it.mark.name : te ? te.name : 'the marked place') + ' for ' + Math.round(+p.ttl || SF.MAGERY.GATE_LIFE) + ' s. Step in and confirm to travel.', '#ffe08a'); }
  for (const m of [o.a, o.b]) FX.push({ k: 'ring', x: m.x, y: m.y, c: '#7aa8ff', t0: GT, dur: .8 });
}
function owStepGate() {
  const pr = GATE_PROMPT; GATE_PROMPT = null; closePanel(); if (!pr || !pr.g.sid) return;
  if (!GATES.includes(pr.g) || pr.g.until <= GT) return log('The gate is no longer there.', '#ffb070');
  P.gateDeb = { until: GT + SF.MAGERY.GATE_DEBOUNCE, out: false };   // step out before the gate asks again, as offline
  owSend('gate', { id: pr.g.sid });
}
const OW_PET_TGT = new Set(['friend', 'anchor']);   // MP-05-07c: the spells a pet of yours may be named for (the mends, cures, boons, the areas' anchor)
function owRelease(t) {
  if (!P.held) return false; const sp = P.held.sp; if (sp.tgt === 'self') t = P;   // Earthshaker: centred on the caster, whatever was tapped
  if (sp.tgt === 'rune') { openPanel('mrunes'); return false; }   // MP-05-06b: Mark Rune and Rune Recall name a rune (owRuneAct)
  if (OW_POINT_TGT.has(sp.tgt) || OW_CHEST_TGT.has(sp.tgt)) { log(`Tap ${sp.tgt === 'ground' ? 'open ground' : sp.tgt === 'adjacent' ? 'free ground next to you' : sp.tgt === 'field' ? 'a field segment or a gate mouth' : 'a chest'} for ${sp.n}.`, '#ffb070'); return false; }
  if (sp.tgt === 'summon' && !(t && t.summon)) { log('Only a summoned creature can be banished. The spell is still held.', '#ffb070'); return false; }   // MP-05-06b: Banish Summon   // Blink Step takes a point (owTap's AIM)
  const nid = t === P ? ONW.nid : t && t.nid;
  if (!nid) { log(`${sp.n} needs a living target. The spell is still held.`, '#ffb070'); return false; }
  if (t !== P && dist(t, P) > (sp.range || SF.SPELL_RANGE) + .5) { log(`Out of range (${sp.range || SF.SPELL_RANGE} m). The spell is still held.`, '#ffb070'); return false; }
  if (t && t.kind === 'remote' && sp.tgt === 'living') {   // the PvP law, part 3: a harmful spell at a person is an attack (an innocent asks twice, as Attack does)
    const no = SF_GREENHAND.harmRefusal(ghActive(), !!t.gh); if (no) { log(no + ' The spell is still held.', '#ffb070'); return false; }
    if ((t.noto || 'innocent') === 'innocent' && !owGuildEnemy(t) && !(P.castConfirm && P.castConfirm.t === t && GT < P.castConfirm.until)) { P.castConfirm = { t, until: GT + 4 }; log(SF_LAW.LINES.confirmSpell(String(t.name).split(',')[0], sp.n), '#ffb070'); return false; }
    P.castConfirm = null; }
  owSend('cast', { op: 'release', nid }); return true;
}
function owReleaseSel() {   // a second tap on the spell: release at the selection (the mends on yourself when nothing is selected)
  const sp = P.held.sp; if (sp.tgt === 'ghost') { const gs = P.sel && P.sel.kind === 'remote' && P.sel.ghost ? P.sel : null; if (gs) return owRelease(gs); return log(`Select a ghost within 2 m for ${sp.n}.`, '#ffb070'); }   // MP-05-06b: Restore Life
  const s = P.sel && P.sel !== P && (P.sel.kind === 'mon' || P.sel.kind === 'remote' || (P.sel.summon && (sp.tgt === 'summon' || sp.tgt === 'anchor')) || (P.sel.kind === 'pet' && P.sel.online && (OW_PET_TGT.has(sp.tgt) || (P.sel.foreign && sp.tgt === 'living')))) && !P.sel.ghost ? P.sel : null;   // MP-05-07c: your pet takes the friendly spells; part 3c: another's summon the harmful ones
  if (s && sp.tgt !== 'rune' && !OW_POINT_TGT.has(sp.tgt) && !OW_CHEST_TGT.has(sp.tgt)) return owRelease(s); if (sp.tgt === 'friend' || sp.tgt === 'self' || sp.tgt === 'anchor' || sp.tgt === 'rune' || OW_POINT_TGT.has(sp.tgt) || OW_CHEST_TGT.has(sp.tgt)) return owRelease(P);   // the mends, the cures and Circle of Cure: on yourself
  log(`Select a living creature for ${sp.n}.`, '#ffb070');
}
/* a tap while a spell is held: the creature or person under the finger, or yourself */
function owHeldTap(hits, w) {
  if (!P.held) return false; if (P.held.sp.tgt === 'rune' || OW_POINT_TGT.has(P.held.sp.tgt) || OW_CHEST_TGT.has(P.held.sp.tgt)) { owRelease(P); return true; }   // MP-05-06b: the rune panel, or a point (owTap's AIM takes ground taps first)
  const tg = P.held.sp.tgt;
  if (tg === 'ghost') { const gh = hits.find(e => e.kind === 'remote' && e.ghost); if (gh) owRelease(gh); else log(`${P.held.sp.n} needs a ghost within 2 m. The spell is still held.`, '#ffb070'); return true; }   // MP-05-06b: Restore Life
  const t = tg === 'summon' ? hits.find(e => e.summon && e.hp > 0) : hits.find(e => (e.kind === 'mon' && e.hp > 0) || (e.kind === 'remote' && !e.ghost) || (tg === 'anchor' && e.summon && e.hp > 0) || (e.kind === 'pet' && e.online && e.hp > 0 && (OW_PET_TGT.has(tg) || (e.foreign && tg === 'living'))));   // MP-05-06b: the banishings name a summon; part 3c: another's summon takes a harmful spell
  if (t) { owRelease(t); return true; }
  if (tg === 'summon') { log('Only a summoned creature can be banished. The spell is still held.', '#ffb070'); return true; }
  if (tg !== 'living' && tapOnSelf(w)) { owRelease(P); return true; }   // QA 2026-12-18: a harmful spell never takes a tap at your feet as you (as offline heldTap)
  log(`${P.held.sp.n} needs a living target. The spell is still held.`, '#ffb070'); return true;
}
function owSpell(p) {   // what the caster hears about its own spell
  const sp = SF.SPELL[p.id], n = sp ? sp.n : 'The spell';
  if (owTravelPhase(p, sp)) return;   // MP-05-06b: a held rune spell opens the rune panel, a held Blink Step aims at the ground
  if (owChestPhase(p, sp)) return;   // MP-05-06b: a held chest spell aims at a chest
  if (owUnveilPhase(p, sp)) return;   // MP-05-06b: a held Unveil aims at the ground
  if (p.ph === 'prep') { P.prep = { sp, t0: GT, t1: GT + (p.dur || sp.prep), x0: P.x, y0: P.y, scroll: !!p.scroll, online: true }; P.held = null; return; }
  if (p.ph === 'held') { if (sp && P.prep && !P.prep.scroll && !p.spent) magOutgrown(sp); P.prep = null; P.held = { sp, t0: GT, until: GT + (p.hold || SF.MAGERY.HOLD), online: true }; try { snd('magic.prepare', { key: 'P' }); } catch (e) { } if (p.spent) log('Its last charge is spent.', '#b6a68a'); if (p.self || sp.effect === 'melee_ward' || sp.effect === 'spell_ward') return;   /* the wards go off as they are held (magic.js prepTick); the server releases them */ if (sp.id === 'magery.56') openPanel('mform');   /* MP-05-06b: Borrowed Form asks for a shape (or tap yourself: the last one) */ log(`${n} is held for ${p.hold || SF.MAGERY.HOLD} s. Tap ${sp.tgt === 'friend' ? 'a person (or yourself)' : sp.tgt === 'anchor' ? 'a person, a creature or yourself at the centre' : sp.tgt === 'self' ? 'yourself (or tap the spell again)' : sp.tgt === 'ghost' ? 'a ghost within 2 m' : 'a creature'} to release; ${mgLetGo()}.`, '#ffe08a'); return; }
  if (PANEL === 'mform') closePanel();   // Borrowed Form: the shape is taken, or the spell is gone
  P.prep = null; if (p.ph !== 'released') P.held = null; else { P.held = null; try { playOnce('CastRelease', 0); if (sp.delay) snd(launchSnd(sp), { key: 'P' }); } catch (e) { } }
  P.spellReadyAt = GT + SF.MAGERY.RECOVERY;
  if (p.ph === 'fizzle') { log(p.scroll ? 'The scroll crumbles and the spell fizzles.' : 'The spell fizzles.', '#a8a8a8'); try { snd('magic.fizzle', { key: 'P' }); } catch (e) { } }
  else if (p.ph === 'interrupted') { log((p.reason || 'Your preparation is interrupted!') + (p.cost ? ` (−${p.cost} mana)` : ''), '#ffb070'); try { snd('magic.fizzle', { key: 'P' }); } catch (e) { } }
  else if (p.ph === 'faded') log(n + ' fades unreleased.', '#a8a8a8');
  else if (p.ph === 'letgo') log('You let ' + n + ' go.', '#a8a8a8');
}
/* MP-05-06b: the server's account of your stats (effective and natural), each boon or hex with its seconds left, and your ward;
   the HUD's chips (magic.js magicChips) read P.mg as offline */
function owStatus(p) {
  for (const s of ['str', 'dex', 'int']) if (Number.isFinite(p[s])) P[s] = p[s];
  if (p.base) P.base = { str: p.base.str, dex: p.base.dex, int: p.base.int };
  const g = P.mg || (P.mg = {}); g.mods = {};
  for (const m of p.mods || []) (g.mods[m.s] || (g.mods[m.s] = {}))[m.v > 0 ? 'pos' : 'neg'] = { v: m.v, until: GT + m.left };
  g.armor = p.armor ? { v: p.armor.v, until: GT + p.armor.left } : null;
  /* the wards: Rebounding Armor's pool and Mirror Ward's charge (magicChips shows 'rebound N' and 'mirror') */
  const wasR = g.reactive; g.reactive = p.rebound ? { pool: p.rebound.pool, until: GT + p.rebound.left } : null; g.mirror = !!p.mirror;
  if (wasR && !g.reactive && !p.mirror && wasR.until > GT + 1) log('Your rebounding armor is spent.');
  /* MP-05-06b: Night Sight's time left (living.js lifts the darkness while P.mg.night > GT) */
  const hadNight = g.night > GT; g.night = p.night ? GT + p.night : 0; if (hadNight && !g.night) log('Your night sight fades.', '#a8a8a8');
  /* MP-05-06b: Veiled Identity's name and Borrowed Form's shape (magicChips shows them, drawForm draws the shape); magicTick tells their end */
  g.disguise = p.disguise ? Object.assign({ name: String(p.disguise.name), until: GT + p.disguise.left }, p.disguise.kit ? { kit: 1, look: SF.CREATION.normalizeLook(p.disguise.look || P.look) } : {}) :   // SBX-6: a kit's disguise carries its face
    (g.disguise && g.disguise.until > GT + .5 ? null : g.disguise);
  g.form = p.form && OW_FORM(p.form.type) ? { type: p.form.type, until: GT + p.form.left } : (g.form && g.form.until > GT + .5 ? null : g.form);
  if (p.rose) log(`Your ${STAT_NAME[p.rose]} rises to ${(P.base || P)[p.rose]}.`, '#ffe08a', 'skill');
  ONW.ctx = Object.assign(SF_MOVEMENT.ctxFor(SF, P), { ghost: P.ghost }); refreshHud();
}
function owMagicEvent(p, a, t) {   // what everyone in view sees: the chant, a fizzle, a missile, the impact, a mend
  const sp = SF.SPELL[p.id];
  if (p.k === 'cast') { if (a && sp) { say(a, sp.chant); FX.push({ k: 'msign', e: a, id: sp.id, t0: GT, dur: (p.dur || sp.prep) + .2 }); } return; }
  if (p.k === 'fizzle') { if (a) FX.push({ k: 'puff', x: a.x, y: a.y, t0: GT, dur: .6 }); return; }
  if (p.k === 'missile' && p.r) { if (Number.isFinite(p.x)) EFX.push({ k: 'groundwarn', id: p.id, x: p.x, y: p.y, r: p.r, t0: GT, at: GT + (p.flight || 1) }); return; }   // MP-05-06b: an area spell's warning ring
  if (p.k === 'missile') { if (a && a !== P && t && sp) try { sndAt(launchSnd(sp), a, { key: 'spell' }); } catch (e) { }
    if (a && t && sp) EFX.push({ k: 'mproj', id: sp.id, from: a, e: t, x: a.x, y: a.y, t0: GT, t1: GT + (p.flight || 1), col: OW_MCOL[sp.id] || '#c8a0ff', until: GT + (p.flight || 1) + .05 }); return; }
  if (p.mirrored) { if (t) { floater(t.x, t.y, 'mirrored', '#d0f0ff'); FX.push({ k: 'ring', x: t.x, y: t.y, c: '#d0f0ff', t0: GT, dur: .6 }); } if (a === P && sp) log(`${String(t && t.name || 'Your target').split(',')[0]}'s mirror ward turns ${sp.n} back on you!`, '#ffb070'); return; }   // the PvP law, part 3: a Mirror Ward
  if (p.k === 'mend') { if (!t) return; if (t === P) P.hp = p.hp; else if (t.kind === 'mon') t.hp = p.hp; FX.push({ k: 'heal', x: t.x, y: t.y, t0: GT, dur: .8 }); floater(t.x, t.y, '+' + (p.amt || 0), '#7ee08a'); try { if (sp) spellSnd(sp, t); } catch (e) { } if (t === P) refreshHud(); return; }
  /* MP-05-06b: the travel spells: a ring (a rune) or a puff (Blink Step) at the end in view; Mark Rune, told to the caster alone */
  if (p.k === 'spell' && Array.isArray(p.from)) {
    const e = p.end ? p.to : p.from, blink = sp && sp.effect === 'movement'; if (!e) return;
    FX.push(blink ? { k: 'puff', x: e[0], y: e[1], t0: GT, dur: .4 } : { k: 'ring', x: e[0], y: e[1], c: '#ffe08a', t0: GT, dur: .8 });
    if (a !== P) try { sndAt('magic.blink', { x: e[0], y: e[1] }, { key: 'blink' + (a ? a.id : '') + !!p.end }); } catch (x) { }   // someone else steps away, or arrives
    if (p.end && a === P) { P.sel = null; P.armed = false; try { if (sp) spellSnd(sp, P); } catch (x) { } if (p.gate) log('You step through the gate.', '#ffe08a'); else if (p.ship) log(`The key pulls you aboard ${p.ship}.`, '#ffe08a'); else if (!blink) log(`The rune pulls you to ${owMarkName(p.to)}.`, '#ffe08a'); refreshHud(); }
    return;
  }
  if (p.k === 'spell' && Array.isArray(p.chest)) { owChestSpellSeen(p, a, sp); return; }   // MP-05-06b: a chest spell
  if (p.k === 'spell' && Array.isArray(p.banished)) { owBanishSeen(p, a, t, sp); return; }   // MP-05-06b: Banish Summon, Mass Banishment
  if (p.k === 'spell' && p.mark !== undefined) { if (a === P) log('The rune now holds ' + p.mark + '.', '#ffe08a'); return; }
  /* MP-05-06b: an area spell lands (the blast; each creature's share follows as its own impact) */
  if (p.k === 'spell' && p.area !== undefined) {
    if (Number.isFinite(p.x)) { FX.push({ k: 'boom', x: p.x, y: p.y, r: sp && sp.effect === 'area_percent_hit' ? 3 : 1.2, t0: GT, dur: .7 }); try { if (sp && sp.effect === 'area_percent_hit') sndAt('combat.blast', { x: p.x, y: p.y }); else if (sp) spellSnd(sp, { x: p.x, y: p.y }); } catch (e) { } }
    if (a === P && !p.area) log((sp ? sp.n : 'The spell') + ' strikes empty ground.', '#a8a8a8');
    else if (a === P && p.pool) log(`${sp ? sp.n : 'The spell'}: ${p.pool} shared by ${p.area}.`, '#c8a0ff', 'combat');
    return;
  }
  /* MP-05-06b: Circle of Cure (a ring at the anchor, the cured and the failed), Cure Venom, Inflict Poison */
  if (p.k === 'spell' && p.cured) {
    if (Number.isFinite(p.x)) FX.push({ k: 'ring', x: p.x, y: p.y, c: '#7be07b', t0: GT, dur: .9 });
    for (const nid of p.cured) { const e = owEnt(nid); if (!e) continue; if (e === P) { P.poison = null; refreshHud(); } else e.poison = null; floater(e.x, e.y, 'cured', '#7ee08a'); }
    for (const nid of p.failed || []) { const e = owEnt(nid); if (e) floater(e.x, e.y, 'cure fails', '#c8c8c8'); }
    try { if (sp && p.cured.length) sndAt('magic.heal', { x: p.x, y: p.y }); } catch (e) { }
    if (a === P) log(`${sp ? sp.n : 'Circle of Cure'}: ${p.cured.length} cured${p.failed && p.failed.length ? ', ' + p.failed.length + ' still poisoned' : ''}.`, '#7ee08a');
    return;
  }
  if (p.k === 'spell' && p.cure) {
    if (!t) return;
    if (p.cure === 'ok') { if (t === P) { P.poison = null; refreshHud(); } else t.poison = null; floater(t.x, t.y, 'cured', '#7ee08a'); try { VFX.drink(t, '#6fc070'); } catch (e) { } try { sndAt('magic.heal', t); } catch (e) { } }
    else if (p.cure === 'fail') { floater(t.x, t.y, 'cure fails', '#c8c8c8'); if (a === P || t === P) log('The poison holds.', '#ffb070'); }
    else if (a === P) log(t === P ? 'You are not poisoned.' : 'Nothing to cure.');
    return;
  }
  if (p.k === 'spell' && p.poison !== undefined) {
    if (!t) return; try { if (sp) spellSnd(sp, t); } catch (e) { }
    if (t.kind === 'mon' && a === P) t.nameUntil = GT + 3;
    if (!p.poison) { floater(t.x, t.y, 'resists', '#c8c8c8'); if (a === P) log(`${t === P ? 'You resist' : t.name + ' resists'} ${sp ? sp.n : 'the poison'}.`, '#c8a0ff', 'combat'); return; }
    floater(t.x, t.y, 'poisoned', '#5bd65b');
    if (a === P) log(`${sp ? sp.n : 'Poison'} → ${t === P ? 'you' : t.name}: tier ${p.poison}${p.resisted ? ' (resisted)' : ''}`, '#7be07b', 'combat');
    return;
  }
  /* MP-05-06b: Veil of Invisibility (the shimmer before the veiled one leaves your view) and Unveil (the eye's ring) */
  if (p.k === 'spell' && p.veil !== undefined) { if (!t) return; try { if (sp) spellSnd(sp, t); } catch (e) { } floater(t.x, t.y, 'shimmers', '#c8e0ff'); FX.push({ k: 'puff', x: t.x, y: t.y, t0: GT, dur: .6 }); if (a === P && t !== P) log((t.name || 'They') + ' fades from sight.', '#c8e0ff'); return; }
  if (p.k === 'spell' && p.unveil !== undefined) {
    if (Number.isFinite(p.x)) { FX.push({ k: 'ring', x: p.x, y: p.y, c: '#fff0a0', t0: GT, dur: 1 }); try { if (sp) spellSnd(sp, { x: p.x, y: p.y }); } catch (e) { } }
    const un = (p.unveil || 0) + (p.mons || 0);   // MP-04-04c: mons, hidden creatures brought out
    if (a === P) log(un ? (p.mons ? `Unveil exposes ${un} hidden thing${un > 1 ? 's' : ''}.` : `Unveil exposes ${un} hidden ${un > 1 ? 'people' : 'person'}.`) : 'Unveil finds nothing hidden.', un ? '#ffe08a' : undefined);
    return;
  }
  /* MP-05-06b: Conjure Rations, Night Sight, Restore Life */
  if (p.k === 'spell' && p.food) { if (!t) return; try { if (sp) spellSnd(sp, t); } catch (e) { } floater(t.x, t.y, 'rations', '#7ee08a'); if (a === P) log('You conjure ' + ((SF.ITEMS[p.food] || {}).n || 'a ration').toLowerCase() + '.', '#7ee08a'); return; }
  if (p.k === 'spell' && p.guise) { if (!t) return; FX.push({ k: 'puff', x: t.x, y: t.y, t0: GT, dur: .6 }); try { if (sp) spellSnd(sp, t); } catch (e) { } if (t === P) { const g = P.mg || {}; if (sp && sp.effect === 'disguise' && g.disguise) log('You now appear as a ' + g.disguise.name.toLowerCase() + '.', '#c8e0ff'); else if (sp && sp.effect === 'transformation' && g.form) log('You take the form of a ' + MON[g.form.type].n + '.', '#c8e0ff'); } return; }   // MP-05-06b: Veiled Identity, Borrowed Form
  if (p.k === 'spell' && p.night !== undefined) { if (!t) return; try { if (sp) spellSnd(sp, t); } catch (e) { } floater(t.x, t.y, 'night sight', '#fff0a0'); if (t === P && a !== P && a) log((a.name || 'Someone') + ' gives you night sight.', '#fff0a0'); return; }
  /* MP-05-06b: Drain Mana, Mana Siphon (magic.js manaSpell's words) and Paralyzing Bind (bindActor's) */
  if (p.k === 'spell' && p.mana !== undefined) {
    if (!t) return; try { if (sp) spellSnd(sp, t); } catch (e) { }
    if (t.kind === 'mon' && a === P) t.nameUntil = GT + 3;
    if (p.resisted) { floater(t.x, t.y, 'resists', '#c8c8c8'); if (a === P) log(`${t === P ? 'You resist' : t.name + ' resists'} ${sp ? sp.n : 'the spell'}.`); return; }
    if (p.none) { floater(t.x, t.y, 'no mana', '#c8c8c8'); if (a === P) log(`${t === P ? 'You have' : t.name + ' has'} no mana to draw.`); return; }
    if (sp && sp.effect === 'mana_transfer') floater(a ? a.x : t.x, a ? a.y : t.y, '+' + p.mana + ' mana', '#8ab0ff'); else floater(t.x, t.y, '\u2212' + p.mana + ' mana', '#8ab0ff');
    return;
  }
  if (p.k === 'spell' && p.bound !== undefined) {
    if (!t) return; try { if (sp) spellSnd(sp, t); } catch (e) { }
    if (t.kind === 'mon' && a === P) t.nameUntil = GT + 3;
    if (p.held) { floater(t.x, t.y, 'already bound', '#c8c8c8'); return; }   // QA III #506: no refresh while bound
    if (p.immune || !(p.bound > 0)) { floater(t.x, t.y, 'immune', '#c8c8c8'); if (a === P && t !== P) log(`${t.name} cannot be bound right now.`); return; }
    t.rooted = GT + p.bound; t.pinHold = GT + p.bound; floater(t.x, t.y, 'bound', '#5fe0d0'); if (t === P) log('Teal bands pin your feet!', '#5fe0d0');
    return;
  }
  if (p.k === 'spell' && p.res) { if (t) { FX.push({ k: 'ring', x: t.x, y: t.y, c: '#fff0c0', t0: GT, dur: 1 }); try { if (sp) spellSnd(sp, t); } catch (e) { } } return; }
  /* MP-05-06b: the wards on yourself (Rebounding Armor's pool, Mirror Ward) */
  if (p.k === 'spell' && (p.rebound !== undefined || p.mirror)) {
    if (!t) return; try { if (sp) spellSnd(sp, t); } catch (e) { }
    if (p.mirror) { floater(t.x, t.y, 'mirror ward', '#d0f0ff'); FX.push({ k: 'ring', x: t.x, y: t.y, c: '#d0f0ff', t0: GT, dur: .6 }); }
    else floater(t.x, t.y, 'rebounding armor ' + p.rebound, '#e8c070');
    return;
  }
  /* MP-05-06b: boons, hexes and wards (one target, or Mass Malison / Circle of Protection around an anchor) */
  if (p.k === 'spell' && (p.stat || p.hexed || p.warded || p.armor !== undefined)) {
    try { if (sp) spellSnd(sp, t || a || P); } catch (e) { }
    const list = p.hexed || p.warded;
    if (list) {
      if (Number.isFinite(p.x)) FX.push({ k: 'ring', x: p.x, y: p.y, c: p.hexed ? '#c97bff' : '#e8d090', t0: GT, dur: .9 });
      for (const nid of list) { const e = owEnt(nid); if (!e) continue; floater(e.x, e.y, p.hexed ? 'cursed' : '+' + p.armor + ' armor', p.hexed ? '#c97bff' : '#e8d090'); if (p.hexed && a === P && e.kind === 'mon') e.nameUntil = GT + 3; }
      if (a === P) log(`${sp ? sp.n : 'Spell'}: ${list.length} ${p.hexed ? 'cursed' : 'warded'}.`, '#c8a0ff');
      return;
    }
    if (!t) return;
    if (p.armor !== undefined) { floater(t.x, t.y, '+' + p.armor + ' armor', '#e8d090'); if (a === P || t === P) log(`${sp ? sp.n : 'Ward'} → ${t === P ? 'you' : t.name}: +${p.armor} armor for ${Math.round(p.dur || 0)} s.`, '#e8d090'); return; }
    if (p.none) { floater(t.x, t.y, 'no stronger', '#c8c8c8'); return; }
    const txt = p.stat.map(s => (p.amt > 0 ? '+' : '−') + Math.abs(p.amt) + ' ' + s.toUpperCase()).join(' ');
    floater(t.x, t.y, txt, p.amt > 0 ? '#9fe8ff' : '#c97bff');
    if (t.kind === 'mon' && a === P && p.amt < 0) t.nameUntil = GT + 3;
    if (a === P || t === P) log(`${sp ? sp.n : 'Spell'} → ${t === P ? 'you' : t.name}: ${txt} for ${Math.round(p.dur || 0)} s.`, '#c8a0ff');
    return;
  }
  if (p.k === 'spell') {
    if (!t) return; try { if (sp) spellSnd(sp, t); } catch (e) { }
    if (p.none) { floater(t.x, t.y, 'no effect', '#c8c8c8'); if (a === P) log((sp ? sp.n : 'The spell') + ': equal minds, no effect.', '#c8a0ff'); return; }
    if (sp && sp.id === 'magery.30') FX.push({ k: 'bolt', x: t.x, y: t.y, t0: GT, dur: .3 }); if (sp && sp.id === 'magery.51') FX.push({ k: 'boom', x: t.x, y: t.y, r: .9, t0: GT, dur: .6 });
    if (sp && sp.id === 'magery.49') FX.push({ k: 'bolt', x: t.x, y: t.y, t0: GT, dur: .3 }); else if (sp && sp.effect === 'shared_damage') FX.push({ k: 'boom', x: t.x, y: t.y, r: .7, t0: GT, dur: .5 });
    if (t.kind === 'mon') { if (p.hp !== undefined) t.hp = p.hp; if (p.max) t.max = p.max; t.hitT = GT; if (p.ward) floater(t.x, t.y - .4, 'ward ' + p.ward, '#e8d090'); if (a === P) t.nameUntil = GT + 3; }
    if (t === P) { P.hp = p.hp; P.lastCombat = GT; refreshHud(); }
    floater(t.x, t.y, p.dmg > 0 ? (t === P ? '-' : '') + p.dmg : '0', t === P ? '#ff6a5a' : '#c8a0ff');
    if (a === P || t === P) log(`${sp ? sp.n : 'Spell'}${p.back ? ' backfires' : ''} → ${t === P ? 'you' : t.name}: ${p.dmg}${p.resisted ? ' (resisted)' : ''}`, t === P ? '#ff9a8a' : '#c8a0ff', 'combat');
  }
}
/* ---------- online items (Server Items v1): the server holds the items; the client shows them and asks ---------- */
/* an item from the server's public form, keeping the same client uid for the same server id (the panels track items by uid) */
function owItem(o) {
  const W = ONW; const uid = W.uidOf.get(o.id); const it = Object.assign(SF.newItem(o.itemDef, o.qty), o.props || {}, { sid: o.id });
  if (uid) it.uid = uid; else W.uidOf.set(o.id, it.uid); return it;
}
/* what a purchase brought and cost, once the server's backpack shows it: a refused one says its own reason and nothing here */
function owBought() {
  const B = ONW.bought; if (!B) return; if (GT > B.until) { ONW.bought = null; return; }
  const got = Object.keys(B.had).map(id => [id, SF.count(P.pack, id) - B.had[id]]).filter(q => q[1] > 0); if (!got.length) return;
  const now = SF.count(P.pack, 'gold'); logBought(got, B.gold - now); for (const [id, n] of got) B.had[id] += n; B.gold = now;
}
function owInventory(inv) {
  const wasWeapon = P.equip.weapon && P.equip.weapon.sid;
  P.pack.items = (inv.pack || []).map(owItem); P.pack.ver = (P.pack.ver || 0) + 1; hsDeedTrack(ONW.invBack); if (ONW.invBack) hsBack(); ONW.invBack = false; owBought();
  const eq = emptyEquip(); for (const s in inv.equip || {}) eq[s] = inv.equip[s] ? owItem(inv.equip[s]) : null; P.equip = eq;
  ONW.ctx = Object.assign(SF_MOVEMENT.ctxFor(SF, P), { ghost: P.ghost });
  if ((P.equip.weapon && P.equip.weapon.sid) !== wasWeapon) { try { SF.swingEquip(P.sw, GT, P.stam, wDef(), dexOf(P), maxStamOf(P)); P.drawn = false; } catch (e) { } }
  try { renderEqWin(true); } catch (e) { } if (PANEL === 'bag' || PANEL === 'kit' || PANEL === 'gear' || PANEL === 'loot' || PANEL === 'trade' || PANEL === 'shiphold') renderPanel(); refreshHud();   // a trade and a ship's hold list the backpack too: what a thief took stayed on offer there
}
/* SBX-8 (server/src/world/gmevents.ts): the props of a Game Master's live events in this realm, [event, id, kind, x, y], drawn with the
   town kit (ENV_SPR td_*). They are pictures only (no collider: the server's collision never knew them) and go when the event stops. */
const OW_GMD = { pieces: [] };
function owGmDecor(list) {
  if (typeof PIECES === 'undefined') return;
  for (const [k, p] of OW_GMD.pieces) { const a = PIECES.get(k); if (!a) continue; const i = a.indexOf(p); if (i >= 0) a.splice(i, 1); if (!a.length) PIECES.delete(k); }
  OW_GMD.pieces = []; if (!Array.isArray(list)) return;
  for (const r of list.slice(0, 200)) {
    if (!Array.isArray(r) || typeof r[2] !== 'string' || !/^td_[a-z_]+$/.test(r[2]) || typeof ENV_SPR === 'undefined' || !ENV_SPR[r[2]] || !Number.isFinite(r[3]) || !Number.isFinite(r[4]) || r[3] < 0 || r[4] < 0 || r[3] >= W || r[4] >= H) continue;
    const p = place(r[2], r[3], r[4]); p.gmEv = String(r[0]); OW_GMD.pieces.push([Math.floor(r[4]) * W + Math.floor(r[3]), p]);
  }
}
/* a dead human foe lies as the figure it fought as: the actor id of the one of its kind who was here (it may leave before its body
   comes, so the last dead are kept) */
function owFell(b) {
  let best = null, bd = 2; for (const e of [...(ONW.fell || []), ...ONW.remotes.values()]) { if (e.kind !== 'mon' || e.type !== b.mon || !e.actorId) continue; const d = Math.hypot(e.x - b.x, e.y - b.y); if (d < bd) { bd = d; best = e; } }
  return best ? best.actorId : undefined;
}
function owRemainsEnter(p, now) {
  if (p.chest) return owChestEnter(p);   // MP-05-09b: an open chest's loot: the chest itself is drawn, not remains
  if (p.ship) return shipOnEnter(p, now);   // UOR-6 step 2: a player ship (src/ships.js); her hold is these remains' contents
  const W = ONW, cont = SF.newContainer(p.pile ? 'pile' : 'corpse'); cont.items = [];   // MP-03-03: the contents come only when opened
  /* a person's body lies as them (src/corpses.js): the figure the server kept (fig: body, appearance, worn items), or for a townsperson the look their id gives */
  let gear = null; if (!p.mon && !p.pile) { try {
    if (p.fig) gear = SF.GEAR.snapshot({ equip: Object.assign(emptyEquip(), p.fig.eq || {}), look: CR.normalizeLook(p.fig.ap || { body: p.fig.b === 'female' ? 'female' : 'male' }) });
    else if (p.owner && SF.GEAR.npcLook) gear = SF.GEAR.snapshot({ equip: emptyEquip(), look: SF.GEAR.npcLook(p.owner, null) }); } catch (x) { gear = null; } }
  const e = { kind: 'corpse', online: true, full: !!p.full, letter: !!p.letter, gear, opened: false, nid: p.nid, id: 2e6 + p.nid, x: p.x, y: p.y, sect: p.sect || 0, name: p.ownerName ? p.ownerName + "'s body" : p.name, mon: p.mon || null, ...(p.mon && SF_RAREHUES.coatOk(p.coat) ? { coat: p.coat } : {}), ...(p.mon && SF_RAREHUES.ok(p.mon, p.hue) ? { hue: p.hue } : {}), pile: !!p.pile,
    mine: !!(p.owner && p.owner === W.charId), owner: p.owner || null, cont, one: Array.isArray(p.one) ? p.one : null, expires: GT + (p.left || 600), t0: GT - 1, skinned: !!p.carved || !p.mon, speed: 0, buf: [[now, p.x, p.y, p.sect || 0, 0]] };
  if (e.mon && MON[e.mon] && MON[e.mon].scout) e.fell = owFell(e);
  W.remotes.set(p.nid, e); ents.unshift(e);
}
/* MP-03-03: everyone in view hears only whether something lies there (full: the glint); what lies there comes to those who opened
   it (or took from it) while they stay beside it. The loot window opens when the server's answer to 'open' arrives. */
function owRemainsItems(p) {
  const W = ONW, e = W.remotes.get(p.nid); if (!e && p.open && p.chest) { W.chestOpen = p; return; }   // MP-05-09b: a lid just lifted; its remains are announced next
  if (e && e.kind === 'ship') return shipOnHold(e, p);   // UOR-6: a ship's hold
  if (!e || e.kind !== 'corpse') return;
  if (p.full !== undefined) e.full = !!p.full; if (p.letter !== undefined) e.letter = !!p.letter;
  if (p.full !== undefined || p.one !== undefined) e.one = Array.isArray(p.one) ? p.one : null;   // ground items: the lone thing lying there (game.js groundOne)
  if (Array.isArray(p.items)) { e.cont.items = p.items.map(owItem); e.opened = true; } else if (!e.full) e.cont.items = [];
  e.cont.ver = (e.cont.ver || 0) + 1;
  if (p.open && (W.opening === p.nid || p.chest)) { W.opening = 0; if (P.ghost || dist(e, P) > 3) return; P.lootOpen = e; openPanel('loot'); try { sndAt('loot.rummage', e); } catch (x) { } return; }
  if (P.lootOpen === e) renderPanel();
}
function owItemCmd(op, a) { if (!ONW || !ONW.items) return false; owSend('item', Object.assign({ op }, a)); return true; }
const owSidOf = u => { const it = [...P.pack.items, ...Object.values(P.equip), ...P.bank.items].find(i => i && i.uid === +u); return it && it.sid; };
/* the game's equip paths (button, double-click, drag, context menu) end here online */
function owEquip(u, slot) { if (P.ghost) { log('Ghosts cannot handle equipment.', '#ffb070'); return false; } const sid = owSidOf(u); if (!sid) return false; owItemCmd('equip', slot ? { item: sid, slot } : { item: sid }); try { snd('item.equip'); } catch (e) { } return true; }
function owUnequip(s) { if (P.ghost) return false; owItemCmd('unequip', { slot: s }); try { snd('item.equip'); } catch (e) { } return true; }
function owMerge(fromU, intoU) { const f = owSidOf(fromU), t = owSidOf(intoU); if (f && t) owItemCmd('merge', { item: f, into: t }); }
/* routed panel actions: the dataset of the clicked control names the item by its client uid */
function owItemAct(a, d) {
  if (a === 'equip') return owEquip(d.u, d.slot);
  if (a === 'uneq') return owUnequip(d.s);
  if (a === 'drop') { const sid = owSidOf(d.u); if (sid) { owItemCmd('drop', d.q ? { item: sid, qty: +d.q } : { item: sid }); try { snd('loot.rummage'); } catch (e) { } } return; }
  if (a === 'split') { const sid = owSidOf(d.u); if (sid && +d.q >= 1) owItemCmd('split', { item: sid, qty: Math.floor(+d.q) }); return; }
  if (a === 'mergekind' || a === 'bagmerge') return owItemCmd('mergeall', {});
  if (a === 'useitem') return owUse(d.id, d.u);
  if (a === 'bandother') return owBandOther();
  if (a === 'slot') return owUseSlot(+d.i + (P.hbPage || 0) * 3);
  const c = P.lootOpen; if (!c || !c.online) return;
  if (a === 'takeall') { owItemCmd('takeall', { from: c.nid }); try { snd('loot.rummage'); } catch (e) { } return; }
  if (a === 'take') { const it = c.cont.items.find(i => i.uid === +d.u); if (!it) return; owItemCmd('take', d.half ? { from: c.nid, item: it.sid, qty: Math.ceil(it.qty / 2) } : { from: c.nid, item: it.sid }); try { snd(it.id === 'gold' ? 'loot.coin' : 'loot.rummage'); } catch (e) { } }
}
/* MP-05-03: using a bandage, a potion or food: the server checks it, spends it and says what happened (owCombat k 'use').
   u: the backpack stack chosen (a click in the bag); without it (the hotbar) the first stack of that kind, clean food first */
function owUse(id, u, on) {
  if (P.ghost) { log('Ghosts cannot handle items.', '#ffb070'); return; }
  const d = SF.ITEMS[id]; if (!d) return;
  const it = (u && P.pack.items.find(i => i.uid === +u && i.id === id)) || P.pack.items.find(i => i.id === id && !i.poison) || (u ? null : P.pack.items.find(i => i.id === id && !(d.use === 'eat' && eqTainted(i))));   // controls C7: a shortcut or a key never eats a stack you know is tainted
  if (!it && !u && d.use === 'eat' && P.pack.items.some(i => i.id === id)) { log('Only tainted ' + d.n.toLowerCase() + ' is left. Eat it from your backpack if you mean to.', '#ffb070'); return; }
  if (!it || !it.sid) { log('You have no ' + d.n.toLowerCase() + '.', '#ffb070'); return; }
  if (SF.CONSUMABLES[id] && SF.CONSUMABLES[id].blast) return owThrow(it);   // MP-05-03b
  owItemCmd('use', on ? { item: it.sid, on } : { item: it.sid });
}
/* Bandage other: the selected character only (controls stage 1: never the nearest stranger) */
/* MP-05-03b: a cinder flask is thrown at the ground (game.js throwFlask): tap a point within 9 m; the server checks the reach, the
   sight and the cooldowns, spends it and bursts it after its fuse */
function owThrow(it) {
  const c = SF.CONSUMABLES[it.id];
  AIM = { kind: 'flask', r: c.radius, range: 9, fn: pt => { AIM = null; if (!it.sid || !P.pack.items.includes(it)) return log('You no longer have the ' + c.n.toLowerCase() + '.', '#ffb070'); owItemCmd('use', { item: it.sid, x: Math.round(pt.x * 100) / 100, y: Math.round(pt.y * 100) / 100 }); } };
  log('Tap the ground to throw the ' + c.n.toLowerCase() + '.');
}
/* MP-08b (server/src/world/party.ts, docs/server/SOCIAL.md "Parties"): the old-school party. The target frame's ⋯ on another player
   offers Invite to party; an invitation opens the Party window (Accept / Decline, 30 s); members see each other's health there and as
   green dots on the minimap (combat { k: 'pstat' } every 2 s); each member may let the party loot their body without a crime. There is
   no party chat: speech stays overhead. The server keeps the party; this page only draws what it is told. */
const OW_PARTY_ACTS = new Set(['pinvite', 'paccept', 'pdecline', 'pleave', 'premove', 'ploot', 'popen']);
function owInParty() { return !!(ONW && ONW.party && ONW.party.members && ONW.party.members.length); }
function owPartyMember(id) { return !!(owInParty() && ONW.party.members.some(m => m.id === id)); }
function owPartyLeads() { return !!(owInParty() && ONW.party.leader === ONW.charId); }
/* your own bodies that still hold something (the server's list, newest first): the map marks them, and you are told where the newest is */
function owBodies() { return ONW && ONW.bodies ? ONW.bodies.filter(b => b.until > GT) : []; }
function owBodyWhere(b) { return awayWords(b.x, b.y); }
function owBodyLine(lead) { const b = owBodies()[0]; return b ? `${lead}Your body lies ${owBodyWhere(b)} with your belongings, for ${Math.max(1, Math.round((b.until - GT) / 60))} more min. The map (M) marks it.` : ''; }
function owPartyNews(p) {
  const W = ONW; if (!W) return;
  if (p.k === 'pstat') { W.pstat = new Map((p.m || []).filter(r => Array.isArray(r) && r.length >= 5).map(r => [r[0], { hp: r[1], x: r[2], y: r[3], ghost: !!r[4] }])); if (PANEL === 'party') renderPanel(); return; }
  if (p.k === 'pinvite') { W.pinv = { from: p.from, name: String(p.name || 'Someone'), until: GT + (p.until || 30) }; log(p.msg || `${W.pinv.name} invites you to join their party.`, '#a0e0a0'); try { snd('ui.open'); } catch (x) { } if (PANEL === 'party') renderPanel(true); else if (!PANEL) openPanel('party'); else log('Press Party on your own target frame to answer.', '#a0e0a0'); return; }   // never pulled out of another window (playtest 2026-12-29: an invitation shut your bank, shop or trade)
  const had = owInParty(); W.party = Array.isArray(p.members) && p.members.length ? { id: p.id, leader: p.leader, members: p.members.map(m => ({ id: String(m.id), nid: m.nid | 0, name: String(m.name || ''), loot: !!m.loot, away: !!m.away })) } : null;
  if (W.party) W.pinv = null; else W.pstat = new Map();
  if (p.msg) log(p.msg, '#a0e0a0');
  if (PANEL === 'party') { if (!W.party && !W.pinv && had) closePanel(); else renderPanel(true); }
  refreshHud();
}
function owPartyPanel() {
  const W = ONW; if (!W) return null; let h = '';
  if (W.pinv && W.pinv.until > GT) h += `<div class="sec">Invitation</div><p class="note">${esc(W.pinv.name)} invites you to join their party (${Math.ceil(W.pinv.until - GT)} s).</p><div class="acts">${btn('paccept', 'Accept', {}, 'ac')}${btn('pdecline', 'Decline', {})}</div>`;
  if (owInParty()) {
    const lead = owPartyLeads(), me = W.party.members.find(m => m.id === W.charId);
    h += `<div class="sec">Party (${W.party.members.length}/${(ONP && ONP.PARTY_MAX) || 10})</div>` + W.party.members.map(m => {
      const self = m.id === W.charId, st = self ? null : W.pstat.get(m.nid), f = self ? P.hp / SF.maxHp(P) : st ? st.hp / 100 : null;
      const sub = self ? 'You' : m.away ? 'lost the connection, place kept' : !st ? 'far away' : st.ghost ? 'ghost' : howFar(st.x, st.y);
      return `<div class="row"><span class="nm">${m.id === W.party.leader ? '★ ' : ''}${esc(m.name || 'Someone')} <small>${sub}${m.loot ? ' · may be looted' : ''}</small></span>${f !== null && !(st && st.ghost) ? hpBar(f) : ''}${lead && !self ? btn('premove', 'Remove', { id: m.id }) : ''}</div>`; }).join('')
      + `<div class="row"><span class="nm">Let my party loot my body</span>${btn('ploot', me && me.loot ? 'On' : 'Off', { on: me && me.loot ? 0 : 1 }, me && me.loot ? 'on' : '')}</div>`
      + `<p class="note">${lead ? 'You lead: choose another player, press ⋯ and Invite to party.' : 'Only the leader invites.'} There is no party chat: speak aloud as always.</p>`
      + `<div class="acts">${btn('pleave', 'Leave party', {})}</div>`;
  }
  if (!h) return null;
  return ['Party', h];
}
PANELS.party = owPartyPanel;
function owPartyAct(a, d) {
  if (a === 'popen') { openPanel('party'); return; }
  if (a === 'pinvite') { const t = P.sel; if (!t || t.kind !== 'remote') return log('Choose another player, then Invite to party.', '#ffb070'); owSend('party', { op: 'invite', nid: t.nid }); return; }
  if (a === 'paccept' || a === 'pdecline') { if (!owSend('party', { op: a === 'paccept' ? 'accept' : 'decline' })) return log('The connection is down for a moment. Try again when it is back.', '#ffb070'); ONW.pinv = null; if (!owInParty()) closePanel(); else renderPanel(true); return; }
  if (a === 'pleave') { owSend('party', { op: 'leave' }); return; }
  if (a === 'premove') { if (d.id) owSend('party', { op: 'remove', id: d.id }); return; }
  if (a === 'ploot') { owSend('party', { op: 'loot', on: d.on === '1' }); return; }
}
/* the minimap (game.js drawMini): party members out of sight as green dots */
function owPartyMini(g, VP) {
  if (!ONW || !owInParty() || !ONW.pstat.size) return;
  for (const st of ONW.pstat.values()) { const up = storeyOf(st.x, st.y), q = up ? storeyHostPt(up, st.x, st.y) : st, dx = q.x - VP.x, dy = q.y - VP.y;   /* upstairs: over the house, as you are drawn */
    if (Math.abs(dx) > 45 || Math.abs(dy) > 45) continue; g.fillStyle = st.ghost ? '#a8b8a8' : '#5fd068'; g.fillRect(dx - 1.6, dy - 1.6, 3.2, 3.2); }
}

/* MP-08c (server/src/world/guilds.ts, docs/server/GUILDS.md): guilds and guild wars, the old-school way. A guild is founded at a
   bank (the bank panel's Guild charter: name, abbreviation, P.GUILD_FOUND_COST gold); members carry "[ABBR]" over their heads;
   guildmates and allies are drawn green and enemies orange (criminals and murderers stay grey and red), and members of guilds at
   war fight each other without the crime warning. The Guild window lists members, ranks and titles, wars, alliances and offers;
   the master and officers invite from another player's ⋯. No guild chat: speech stays overhead. The server keeps the guild; this
   page only draws what it is told and sends what is pressed. */
const OW_GUILD_ACTS = new Set(['gopen', 'ginvite', 'gaccept', 'gdecline', 'gresign', 'gremove', 'grank', 'gtitle', 'gcharter', 'gshow', 'gdir', 'gdeclare', 'ganswer', 'gwithdraw', 'gend', 'gfound']);
function owGuild() { return ONW && ONW.guild ? ONW.guild : null; }
function owGuildRank() { const g = owGuild(); return g ? g.rank : null; }
/* 'guild' | 'ally' | 'enemy' | null for someone you see (yourself: null) */
function owGuildStanding(e) {
  if (!e || e === P || e.kind !== 'remote') return null;
  const mine = owBannerSide(); if (mine && e.bs && e.bs !== mine) return 'enemy';   // BW-04: sworn to the other side of the banner war
  const g = owGuild(); if (!g || !e.g) return mine && e.bs === mine ? 'ally' : null;
  if (e.g === g.id) return 'guild'; if (g.wars.some(x => x.id === e.g)) return 'enemy'; if (g.allies.some(x => x.id === e.g)) return 'ally'; return mine && e.bs === mine ? 'ally' : null;
}
/* BW-03/04 (docs/design/BANNER_WAR.md): the banner war, the Crown's Oath against the Scarlet Pact. The server keeps who is sworn;
   this page draws "[Oath]" or "[Pact]" after a sworn player's name, the other side orange and your own side green, and lets you fight
   an enemy without the crime warning. The banner stones (where one swears) come with the strongholds. */
const OW_BS = { o: 'oath', p: 'pact' }, OW_BS_TAG = { oath: 'Oath', pact: 'Pact' };
function owBannerSide() { return ONW && ONW.banner && (ONW.banner.side === 'oath' || ONW.banner.side === 'pact') ? ONW.banner.side : ''; }
function owBannerTag(e) { if (!ONW) return ''; const s = e === P ? owBannerSide() : e && e.kind === 'remote' ? e.bs : ''; return OW_BS_TAG[s] || ''; }
function owBannerNews(p) {
  const W = ONW; if (!W) return;
  if (p.b && typeof p.b === 'object') W.banner = p.b;
  if (p.ask && typeof p.ask === 'object') { const a = p.ask, d = Array.isArray(a.drop) ? a.drop.slice(0, 100) : []; log(`Swear ${String(a.guild || 'your guild')} to the ${a.side === 'pact' ? 'Scarlet Pact' : "Crown's Oath"}? ${d.length ? 'These cannot follow and leave the guild: ' + d.map(x => String(x.name || 'someone') + ' (' + String(x.why || '') + ')').join(', ') + '. ' : ''}${a.later ? a.later + ' away will be asked when they return. ' : ''}Swear again to confirm.`, '#e0c070'); }
  if (p.ask && typeof p.ask === 'object') W.bannerAsk = p.ask; else if (p.b) W.bannerAsk = null;
  if (p.msg) log(String(p.msg), '#e0c070');
  if (PANEL === 'bannerstone' || PANEL === 'bwstd') renderPanel(true);
  refreshHud();
}
/* BW-02: the banner stone's window (docs/design/BANNER_WAR.md §3). Use a side's stone in its stronghold (E or the Interact button):
   the window shows your standing, the two sides and which is open, and Swear or Resign. A guildmaster swearing the guild first sees
   who cannot follow (they leave the guild) and swears again to confirm. Carved-wood panel, like every other: it never hides the HUD
   and walking (WASD, the stick) closes nothing. The server decides everything; this page only asks. */
const OW_BANNER_ACTS = new Set(['bwswear', 'bwconfirm', 'bwresign', 'bwview', 'bwgive', 'bwsteal', 'bwtake', 'bwplace',
  'bwstand', 'bwvote', 'bwtithe', 'bwproclaim', 'bwappoint', 'bwunappoint', 'bwhire', 'bwfire', 'bwtax', 'bwgear', 'bwheal', 'bwtraps', 'bwtrapset', 'bwdisarm']);   // BW-07/08; BW-08b traps
/* BW-05/06: kill points, ranks, war marks and the four town standards. The server keeps all of it; this page shows it on the banner
   stone and in the standard's own window (stand by a pedestal, a plinth or a fallen standard and press E or Interact): Steal (Stealing
   80.0), Take up, Set down. A bearer's name glows purple and the standard rides over its shoulder; the realm's sworn hear every move. */
const OW_STD_TOWN = { mynoc: 'Mynoc', vespar: 'Vespar', skara: 'Brackenwold', moonglen: 'Moonglen' };
function owStdNews(p) {
  const W = ONW; if (!W) return;
  if (Array.isArray(p.list)) { WFX.standards(W.standards, p.list); W.standards = p.list.slice(0, 8).filter(s => s && OW_STD_TOWN[s.town]); W.standardsAt = GT; if (typeof bwStandards === 'function') bwStandards(W.standards); }
  if (p.msg) log(String(p.msg), '#c9a0ff');
  if (PANEL === 'bannerstone' || PANEL === 'bwstd') renderPanel(true);
}
/* the town whose standard this character bears, or '' */
function owStdCarrier(e) { if (typeof ONW === 'undefined' || !ONW) return ''; if (e === P) return ONW.banner && OW_STD_TOWN[ONW.banner.carry] ? ONW.banner.carry : ''; return e && e.kind === 'remote' && e.sc ? e.sc : ''; }
function owStdDraw(g, e, x, y) { const t = owStdCarrier(e); if (!t || typeof bwCarryDraw !== 'function') return; const s = (ONW.standards || []).find(o => o.town === t); bwCarryDraw(g, x, y, s && s.holder); }
function owStdTime(ms) { const n = Math.ceil(Math.max(0, ms | 0) / 60000), h = Math.floor(n / 60), m = n % 60; return h ? `${h} h ${m} min` : `${m} min`; }
/* one standard's line: where it is and what its clock says (ms counts down from when the list came) */
function owStdLine(s) {
  const W = ONW, el = Math.max(0, (GT - (W.standardsAt || GT)) * 1000), side = x => x === 'oath' ? "Crown's Oath" : x === 'pact' ? 'Scarlet Pact' : '';
  const held = s.holder ? `held by the ${side(s.holder)}` + (s.held > el ? ` (safe for ${owStdTime(s.held - el)})` : '') : 'held by nobody';
  const where = s.state === 'home' ? 'on its pedestal' : s.state === 'carried' ? `carried (${owStdTime(s.carry - el)} left)` : s.state === 'ground' ? `on the ground (${owStdTime(s.carry - el)} left)`
    : s.turned ? `turned at ${s.plinth === 'oath' ? 'Oathwatch' : 'Scarlet Spire'}` : `turning at ${s.plinth === 'oath' ? 'Oathwatch' : 'Scarlet Spire'} (${owStdTime(s.turn - el)} left)`;
  return `<div class="row"><span class="nm">${esc(OW_STD_TOWN[s.town])} <small>${esc(held)} · ${esc(where)}</small></span></div>`;
}
function owStdPanel() {
  const W = ONW; if (!W || !W.bannerOn) return null;
  const at = W.stdAt, b = W.banner || {}, mine = b.side === 'oath' || b.side === 'pact' ? b.side : null, carry = owStdCarrier(P);
  let h = '<div class="sec">Town standards</div>';
  if (at && at.kind === 'pedestal') h += `<p class="note">The standard of ${esc(OW_STD_TOWN[at.town] || at.n || '')}. A side holds a town by turning its standard a day on the side's plinth and bringing it home.</p>`;
  else if (at && at.kind === 'plinth') h += `<p class="note">The standard plinth of the ${at.side === 'oath' ? "Crown's Oath" : 'Scarlet Pact'}. Stolen standards turn here for a day.</p>`;
  else if (at && at.kind === 'ground') h += `<p class="note">The standard of ${esc(OW_STD_TOWN[at.town] || '')} lies here. Any sworn character may take it up.</p>`;
  for (const s of W.standards || []) h += owStdLine(s);
  if (!mine) h += '<p class="note">Only those sworn to a side may take a standard.</p>';
  else {
    const acts = [];
    if (carry) acts.push(btn('bwplace', 'Set down the standard', {}, 'ac'));
    else if (at && at.kind === 'ground') acts.push(btn('bwtake', 'Take up the standard', {}, 'ac'));
    else if (at) { acts.push(btn('bwsteal', 'Steal the standard', {}, 'ac')); if (at.kind === 'plinth' && at.side === mine) acts.push(btn('bwtake', 'Take up a turned standard', {})); }
    acts.push(btn('bwtraps', 'Side traps', {}));   // BW-08b
    if (acts.length) h += `<div class="acts">${acts.join('')}</div>`;
    h += `<p class="note">${carry ? `You bear the standard of ${esc(OW_STD_TOWN[carry])}. You cannot hide, travel by magic or ride; leaving the world gives it back.` : 'Stealing a standard needs 80 Stealing. Its bearer has an hour to reach the side\'s plinth.'}</p>`;
  }
  return ['Standard', h];
}
PANELS.bwstd = owStdPanel;
/* BW-08b: side traps. A sworn tinker (Tinkering 90) sets one where it stands, in a town its side holds (near the standard) or in its
   own stronghold, for war marks, iron and (gas, explosion) a potion; it harms only the side's enemies. The server sends what this
   character can see (combat { k: 'btraps', list }): its own side's always, an enemy's only within its Detecting Hidden reach. */
const OW_TRAP_N = { saw: 'Saw trap', spike: 'Spike trap', gas: 'Gas trap', explosion: 'Explosion trap' };
function owTrapNews(p) {
  const W = ONW; if (!W || !Array.isArray(p.list)) return;
  W.traps = p.list.slice(0, 80).filter(t => t && OW_TRAP_N[t.kind] && Number.isSafeInteger(t.id) && Number.isFinite(t.x) && Number.isFinite(t.y));
  if (typeof bwTraps === 'function') bwTraps(W.traps);
  if (PANEL === 'bwtraps') renderPanel(true);
}
/* a seen trap within reach of you (online), nearest first */
function owTrapNear(r) { const W = ONW; if (!W || !P || !Array.isArray(W.traps)) return null; let best = null, bd = r; for (const t of W.traps) { const d = Math.hypot(t.x - P.x, t.y - P.y); if (d <= bd) { bd = d; best = t; } } return best; }
function owTrapPanel() {
  const W = ONW; if (!W || !W.bannerOn) return null;
  const B = typeof SF_BANNER !== 'undefined' ? SF_BANNER : null, b = W.banner || {}, mine = b.side === 'oath' || b.side === 'pact' ? b.side : null;
  let h = '<div class="sec">Side traps</div>';
  const near = (W.traps || []).filter(t => P && Math.hypot(t.x - P.x, t.y - P.y) <= 3).slice(0, 8);   // QA III #506: P.sect is the facing, not a floor (traps are all on the ground)
  for (const t of near) { const own = mine && t.side === mine;
    h += `<div class="row"><span class="nm">${esc(OW_TRAP_N[t.kind])} <small>${own ? (t.mine ? 'yours' : 'your side\'s') : 'the enemy\'s'}</small></span>${btn('bwdisarm', own ? 'Take up' : 'Disarm', { id: t.id })}</div>`; }
  if (near.length) h += '<p class="note">Taking up your own costs nothing back. Disarming an enemy\'s needs Remove Trap 80; a slip sets it off.</p>';
  if (!mine) h += '<p class="note">Only those sworn to a side set its traps.</p>';
  else {
    h += `<p class="note">Set one where you stand, near a standard your side holds or in your stronghold. It harms only the side's enemies, and they see it only with Detecting Hidden. Needs Tinkering 90; at most ${B ? B.CFG.trapMax : 15} for the side.</p>`;
    const T = B ? B.TRAPS : {};
    for (const k of Object.keys(OW_TRAP_N)) { const t = T[k] || {}, item = t.item && SF.ITEMS[t.item] ? ', ' + SF.ITEMS[t.item].n.toLowerCase() : '';
      h += `<div class="row"><span class="nm">${esc(OW_TRAP_N[k])} <small>${t.where === 'fort' ? 'stronghold' : t.where === 'town' ? 'held town' : 'town or stronghold'} · ${t.iron | 0} iron${esc(item)}</small></span>${btn('bwtrapset', 'Set', { kind: k })}<span class="v">${t.marks | 0}</span></div>`; }
  }
  return ['Side traps', h];
}
PANELS.bwtraps = owTrapPanel;
Object.assign(window.__SF, { owGuildStanding, owTrapPanel, owTrapNews, owTrapNear });
Object.assign(window.__SF, { owRecAgain, owInventory, owCounterAct, owBar, owStdPanel, owStdNews, owStdCarrier, owStdOnw: o => { ONW = o; }, owHotbarSync, owUseNews, owPartyNews, armedLine, ONP });   // for the browser suites (a page only fools itself: the server decides)
function owStdOpen(at) { const W = ONW; if (!W || !W.bannerOn) return log('The banner war is not open on this server.', '#ffb070'); W.stdAt = at; openPanel('bwstd'); }
function owBannerOpen(stone) {
  const W = ONW; if (!W || !W.bannerOn) return log('The banner war is not open on this server.', '#ffb070');
  W.bannerStone = stone; W.bannerAsk = null; owSend('banner', { op: 'view' }); openPanel('bannerstone');
}
function owBannerDays(ms) { const d = Math.max(1, Math.ceil((ms || 0) / 86400000)); return d + (d === 1 ? ' day' : ' days'); }
function owBannerPanel() {
  const W = ONW; if (!W || !W.bannerOn) return null;
  const st = W.bannerStone, side = st && (st.side === 'oath' || st.side === 'pact') ? st.side : 'oath', B = typeof SF_BANNER !== 'undefined' ? SF_BANNER : null;
  const S = B ? B.SIDE[side] : { name: side === 'pact' ? 'Scarlet Pact' : "Crown's Oath", patron: '', stronghold: '' }, o = side === 'oath' ? 'pact' : 'oath', O = B ? B.SIDE[o] : { name: o === 'pact' ? 'Scarlet Pact' : "Crown's Oath" };
  const b = W.banner || {}, mine = b.side === 'oath' || b.side === 'pact' ? b.side : null, c = b.counts || { oath: 0, pact: 0 }, open = b.open || { oath: true, pact: true };
  const far = !st || !P || Math.hypot(st.x - P.x, st.y - P.y) > 3;
  let h = `<div class="sec">The banner stone of the ${esc(S.name)}</div>`;
  h += `<p class="note">${side === 'oath' ? 'Sworn to Lord Scottish and the King\'s peace.' : 'Sworn to Vharra the Red. The Pact takes murderers.'} Those sworn to one side may fight and loot those sworn to the other anywhere, in town too, without crime, and the town guard stays out of it. Greenhands cannot swear.</p>`;
  h += `<div class="row"><span class="nm">${esc(S.name)} <small>${c[side] | 0} sworn · ${open[side] ? 'open' : 'full for now'}</small></span></div><div class="row"><span class="nm">${esc(O.name)} <small>${c[o] | 0} sworn · ${open[o] ? 'open' : 'full for now'}</small></span></div>`;
  h += '<div class="sec">You</div>';
  if (mine) h += `<div class="row"><span class="nm">${esc(String(b.title || ''))} <small>rank ${b.rank | 0} · ${b.kp | 0} kill points${b.def ? ` · ${b.def | 0} in deficit` : ''} · ${b.marks | 0} war marks · treasury ${b.treasury | 0}</small></span></div>`;   // BW-05
  if (mine) h += `<p class="note">You are sworn to the ${esc(B ? B.SIDE[mine].name : mine)}${b.guild ? ' with your guild' : ''}.${b.resigning ? ` You are leaving: you stay sworn, and an enemy, for ${owBannerDays(b.resignLeft)} more.` : ''}</p>`;
  else h += `<p class="note">You are sworn to no side.${b.rejoinLeft > 0 ? ` You left a side not long ago: you may swear again in ${owBannerDays(b.rejoinLeft)}.` : ''}</p>`;
  const a = W.bannerAsk;
  if (a && a.side === side) {
    const d = Array.isArray(a.drop) ? a.drop.slice(0, 100) : [];
    h += `<div class="sec">Swear ${esc(String(a.guild || 'your guild'))} to the ${esc(S.name)}?</div>`;
    h += d.length ? `<p class="note">These cannot follow and will leave the guild:</p>` + d.map(x => `<div class="row"><span class="nm">${esc(String(x.name || 'someone'))} <small>${esc(String(x.why || ''))}</small></span></div>`).join('') : '<p class="note">Everyone in the world can follow.</p>';
    if (a.later) h += `<p class="note">${a.later | 0} away will be asked when they next come into the world.</p>`;
    h += `<div class="acts">${btn('bwconfirm', 'Swear the guild', {}, 'ac')}${btn('bwview', 'Not now', {})}</div>`;
  } else if (far) h += '<p class="note">Stand at the banner stone to swear or resign.</p>';
  else if (!mine && ghActive()) h += `<div class="acts"><button class="btn sm" disabled aria-disabled="true" title="Greenhands cannot join the war">Swear to the ${esc(S.name)}</button></div><p class="note">Greenhands cannot join the war. Your Greenhand standing ends after 5 hours of play, or say "I WANT TO REVOKE MY GREENHAND STATUS" twice to give it up now.</p>`;   // playtest 2026-12-12: greyed with its reason (the server refuses a Greenhand's swear)
  else if (!mine) h += `<div class="acts">${btn('bwswear', 'Swear to the ' + esc(S.name), {}, open[side] ? 'ac' : '')}</div><p class="note">Only one character of an account may be sworn. A guildmaster swears the whole guild; a member of a guild cannot swear alone. Leaving takes 7 days, and you may not swear again for 7 days after.</p>`;
  else if (!b.resigning) h += `<div class="acts">${btn('bwresign', b.guild ? 'Resign the guild from the side' : 'Resign from the side', {})}</div><p class="note">You stay sworn, and an enemy, for 7 days after you resign.</p>`;
  if (mine && !b.resigning) {   // BW-05: the daily gift to a member of your side you have chosen
    const t = P && P.sel && P.sel.kind === 'remote' && P.sel.bs === mine ? P.sel : null;
    h += `<div class="sec">Give points</div><p class="note">Once a day you may give 5 kill points to a member of your side (4 arrive). You need 10.</p>`;
    h += t ? `<div class="acts">${btn('bwgive', 'Give 5 to ' + esc(String(t.name || 'them')), {}, b.gift ? 'ac' : '')}</div>` : '<p class="note">Choose a member of your side first.</p>';
  }
  if (Array.isArray(W.standards) && W.standards.length) { h += '<div class="sec">Town standards</div>'; for (const s of W.standards) h += owStdLine(s); }   // BW-06
  if (mine && mine === side) h += owBannerOffices(b, far);
  if (mine) h += `<div class="acts">${btn('bwtraps', 'Side traps', {})}</div>`;   // BW-08b   // BW-07/08: the side's offices, the quartermaster and the healer
  if (P && P.ghost && !far) h += `<div class="sec">The healer</div><p class="note">The healer of the ${esc(S.name)} restores the side's own dead here${side === 'oath' ? ', but no murderer' : ', murderers too'}.</p><div class="acts">${btn('bwheal', 'Be restored', {}, 'ac')}</div>`;
  return ['Banner stone', h];
}
PANELS.bannerstone = owBannerPanel;
/* BW-07 / BW-08: the commander's election, the offices of the held towns, the quartermaster (carved-wood rows, big buttons for phones) */
const OW_TOWNS_N = { mynoc: 'Mynoc', vespar: 'Vespar', skara: 'Brackenwold', moonglen: 'Moonglen' };
function owBannerOffices(b, far) {
  const o = b.office; if (!o || typeof o !== 'object') return '';
  const B = typeof SF_BANNER !== 'undefined' ? SF_BANNER : null, e = o.elect || {}, left = owBannerHours(e.left);
  let h = '<div class="sec">Commander</div>';
  h += `<div class="row"><span class="nm">${o.commander ? esc(String(o.commander)) : 'None yet'} <small>tithe ${o.tithe | 0} % of the marks the side earns</small></span></div>`;
  if (e.ph === 'stand') h += `<p class="note">Candidates stand for ${left} more${e.cands && e.cands.length ? ': ' + e.cands.map(c => esc(String(c.name || '?'))).join(', ') : ''}.</p>` + (!far && e.may && !e.stood ? `<div class="acts">${btn('bwstand', 'Stand for commander', {}, 'ac')}</div>` : e.may ? '' : '<p class="note">Rank 6 and up may stand and vote.</p>');
  else if (e.ph === 'vote') { h += `<p class="note">The vote is open for ${left} more.${e.voted ? ' You have voted.' : ''}</p>`; if (!far && e.may && !e.voted) h += `<div class="acts">${(e.cands || []).slice(0, 10).map(c => btn('bwvote', 'Vote ' + esc(String(c.name || '?')), { id: c.id })).join('')}</div>`; }
  else h += `<p class="note">The next election opens in ${left}.</p>`;
  if (o.me && !far) {
    h += `<div class="acts">${[0, 10, 20, 30, 50].map(t => btn('bwtithe', 'Tithe ' + t + ' %', { pct: t }, t === (o.tithe | 0) ? 'ac' : '')).join('')}</div>`;
    h += `<div class="row"><input id="bwproc" type="text" maxlength="120" placeholder="A line for every sworn member of your side" style="flex:1;min-width:0">${btn('bwproclaim', 'Speak', {})}</div>`;
  }
  const towns = Array.isArray(o.towns) ? o.towns : [];
  if (towns.length) h += '<div class="sec">Towns your side holds</div>';
  const sel = P && P.sel && P.sel.kind === 'remote' && P.sel.bs === b.side ? P.sel : null;
  for (const t of towns.slice(0, 4)) {
    const T = OW_TOWNS_N[t.town] || t.town;
    h += `<div class="row"><span class="nm">${esc(T)} <small>sheriff ${t.sheriff ? esc(String(t.sheriff)) : 'none'} · steward ${t.steward ? esc(String(t.steward)) : 'none'} · tax ${(t.tax > 0 ? '+' : '') + (t.tax | 0)} % · ${t.guards | 0} guard${(t.guards | 0) === 1 ? '' : 's'}</small></span></div>`;
    if (far) continue;
    let acts = '';
    if (o.me) { acts += sel ? btn('bwappoint', 'Make ' + esc(String(sel.name || 'them')) + ' sheriff', { town: t.town, office: 'sheriff' }) + btn('bwappoint', '… steward', { town: t.town, office: 'steward' }) : '';
      acts += btn('bwunappoint', 'No sheriff', { town: t.town, office: 'sheriff' }) + btn('bwunappoint', 'No steward', { town: t.town, office: 'steward' }); }
    if (o.me || t.sheriffMe) acts += btn('bwhire', 'Hire a guard', { town: t.town }) + btn('bwfire', 'Send one home', { town: t.town });
    if (o.me || t.stewardMe) acts += (B ? B.CFG.taxSteps : [-25, 0, 25, 50]).map(x => btn('bwtax', 'Tax ' + (x > 0 ? '+' : '') + x + ' %', { town: t.town, pct: x }, x === (t.tax | 0) ? 'ac' : '')).join('');
    if (acts) h += `<div class="acts">${acts}</div>`;
  }
  if (o.me && !towns.length) h += '<p class="note">Choose a member of your side to name them sheriff or steward of a town you hold.</p>';
  /* the quartermaster: swear a piece of yours to the side for war marks */
  const C = B ? B.CFG.gearCost : { metal: 1000, leather: 750, cloth: 200 }, now = Date.now();
  const mineItems = (P ? (P.pack.items || []).concat(Object.values(P.equip || {}).filter(Boolean)) : []).filter(it => it && it.sid && SF.ITEMS[it.id] && (B ? B.gearKind(SF.ITEMS[it.id]) : SF.ITEMS[it.id].slot)).slice(0, 30);
  h += `<div class="sec">The quartermaster</div><p class="note">Swear a piece to the side for 21 days: metal and weapons ${C.metal}, leather ${C.leather}, cloth ${C.cloth} war marks. It takes the side's colours, cannot be stolen, stays with you at death while you are sworn, and only the side may wear it (your rank sets how many at once).</p>`;
  if (!far) for (const it of mineItems) { const d = SF.ITEMS[it.id], k = B ? B.gearKind(d) : 'cloth', sw = it.sworn && it.sworn.until > now;
    h += `<div class="row"><span class="nm">${esc(SF.itemName ? SF.itemName(it) : d.n)}${sw ? ` <small>sworn ${owBannerDays(it.sworn.until - now)}</small>` : ''}</span>${btn('bwgear', sw ? 'Renew' : 'Swear', { sid: it.sid })}<span class="v">${C[k] | 0}</span></div>`; }
  return h;
}
function owBannerHours(ms) { const h = Math.max(1, Math.ceil((ms || 0) / 3600000)); return h >= 48 ? owBannerDays(ms) : h + (h === 1 ? ' hour' : ' hours'); }
function owBannerAct(a, el) {
  const W = ONW, st = W.bannerStone, side = st && (st.side === 'oath' || st.side === 'pact') ? st.side : null, d = (el && el.dataset) || {};
  if (a === 'bwstand') { owSend('banner', { op: 'stand' }); return; }   // BW-07
  if (a === 'bwvote') { if (d.id) owSend('banner', { op: 'vote', id: d.id }); return; }
  if (a === 'bwtithe') { owSend('banner', { op: 'tithe', pct: parseInt(d.pct, 10) | 0 }); return; }
  if (a === 'bwproclaim') { const f = document.getElementById('bwproc'), t = f ? String(f.value || '').trim().slice(0, 120) : ''; if (t) { owSend('banner', { op: 'proclaim', text: t }); f.value = ''; } return; }
  if (a === 'bwappoint') { const t = P.sel; if (t && t.kind === 'remote' && t.nid) owSend('banner', { op: 'appoint', town: d.town, office: d.office, to: t.nid }); return; }
  if (a === 'bwunappoint') { owSend('banner', { op: 'appoint', town: d.town, office: d.office }); return; }
  if (a === 'bwhire' || a === 'bwfire') { owSend('banner', { op: a === 'bwhire' ? 'hire' : 'fire', town: d.town }); return; }
  if (a === 'bwtax') { owSend('banner', { op: 'tax', town: d.town, pct: parseInt(d.pct, 10) | 0 }); return; }
  if (a === 'bwgear') { if (d.sid) owSend('banner', { op: 'gear', item: d.sid }); return; }   // BW-08
  if (a === 'bwheal') { owSend('banner', { op: 'heal' }); return; }
  if (a === 'bwtraps') { openPanel('bwtraps'); return; }   // BW-08b
  if (a === 'bwtrapset') { if (OW_TRAP_N[d.kind]) owSend('banner', { op: 'trap', kind: d.kind }); return; }
  if (a === 'bwdisarm') { const id = parseInt(d.id, 10); if (id > 0) owSend('banner', { op: 'disarm', trap: id }); return; }
  if (a === 'bwview') { W.bannerAsk = null; owSend('banner', { op: 'view' }); return; }
  if (a === 'bwgive') { const t = P.sel; if (t && t.kind === 'remote' && t.nid) owSend('banner', { op: 'give', to: t.nid }); return; }   // BW-05
  if (a === 'bwtake') { const at = W.stdAt, s = at && (at.town ? { town: at.town } : (W.standards || []).find(o => o.state === 'plinth' && o.plinth === at.side && o.turned)); owSend('banner', s && OW_STD_TOWN[s.town] ? { op: 'take', town: s.town } : { op: 'take' }); return; }   // BW-06: by name (several may share a plinth)
  if (a === 'bwplace') { owSend('banner', { op: 'place' }); return; }
  if (a === 'bwsteal') { const at = W.stdAt, s = at && (at.town ? (W.standards || []).find(o => o.town === at.town) : (W.standards || []).find(o => o.state === 'plinth' && o.plinth === at.side && (o.plinth !== owBannerSide() || o.turned)) || (W.standards || []).find(o => o.state === 'plinth' && o.plinth === at.side));
    if (!s) return log('There is no standard here.', '#ffb070'); owSend('thief', { op: 'steal', standard: s.town }); return; }
  if (a === 'bwresign') { if (!(P.bwResign && GT < P.bwResign)) { P.bwResign = GT + 4; return log('Press Resign again to leave your side. You stay sworn for 7 days.', '#ffb070'); } P.bwResign = 0; owSend('banner', { op: 'resign' }); return; }
  if (!side) return;
  if (a === 'bwswear') { owSend('banner', { op: 'swear', side }); return; }
  if (a === 'bwconfirm') { W.bannerAsk = null; owSend('banner', { op: 'swear', side, confirm: true }); return; }
}
function owGuildEnemy(e) { return typeof ONW !== 'undefined' && !!ONW && owGuildStanding(e) === 'enemy'; }
/* the abbreviation drawn after a name: another player's when shown, your own when you show it */
function owGuildAbbr(e) { if (!ONW) return ''; if (e === P) { const g = owGuild(); return g && g.show ? g.abbr : ''; } return e && e.kind === 'remote' ? e.ga || '' : ''; }
function owGuildNews(p, t) {
  const W = ONW; if (!W) return;
  if (p.k === 'gtag') { if (t && t.kind === 'remote') { t.gd = !!p.gd; t.g = Number.isSafeInteger(p.g) ? p.g : 0; t.ga = typeof p.ga === 'string' ? p.ga.slice(0, 4) : ''; t.bs = OW_BS[p.bs] || ''; t.sc = OW_STD_TOWN[p.sc] ? p.sc : ''; } return; }   // BW-04: bs, the side; BW-06: sc, the standard it bears
  if (p.k === 'gdir') { W.gdir = Array.isArray(p.list) ? p.list.slice(0, 500) : []; if (PANEL === 'guildhall' || PANEL === 'bank') renderPanel(); return; }
  if (p.k === 'ginvite') { W.ginv = { name: String(p.name || 'Someone'), guild: String(p.guild || ''), abbr: String(p.abbr || ''), until: GT + (p.until || 30) }; log(p.msg || `${W.ginv.name} invites you to join ${W.ginv.guild}.`, '#a0e0a0'); try { snd('ui.open'); } catch (x) { } if (!PANEL) openPanel('guildhall'); else if (PANEL === 'guildhall') renderPanel(true); else log('Press Guild on your own target frame to answer.', '#a0e0a0'); return; }   // never pulled out of another window
  const had = !!W.guild; W.guild = p.g && typeof p.g === 'object' ? p.g : null; if (W.guild) W.ginv = null;
  if (p.msg) log(p.msg, '#a0e0a0');
  if (PANEL === 'guildhall') { if (!W.guild && !W.ginv && had) closePanel(); else renderPanel(); }
  refreshHud();
}
const OW_RANK = { master: 'Guildmaster', officer: 'Officer', member: 'Member' };
function owGuildPanel() {
  const W = ONW; if (!W || !W.guildOn) return null; let h = '';
  if (W.ginv && W.ginv.until > GT) h += `<div class="sec">Invitation</div><p class="note">${esc(W.ginv.name)} invites you to join ${esc(W.ginv.guild)} [${esc(W.ginv.abbr)}] (${Math.ceil(W.ginv.until - GT)} s).</p><div class="acts">${btn('gaccept', 'Join', {}, 'ac')}${btn('gdecline', 'Decline', {})}</div>`;
  const g = owGuild();
  if (!g) {
    if (!h) h += `<p class="note">You belong to no guild. Found one at any bank with a guild charter (${(ONP && ONP.GUILD_FOUND_COST) || 5000} gold), or ask a guildmaster or officer to invite you.</p>`;
    return ['Guild', h];
  }
  const master = g.rank === 'master', officer = g.rank === 'officer', name = id => { const m = g.members.find(x => x.id === id); return m ? m.name : ''; };
  h += `<div class="sec">${esc(g.name)} [${esc(g.abbr)}]${g.pending ? ' <small>(sealing the charter…)</small>' : ''}</div>`;
  h += `<p class="note">${g.charter ? esc(g.charter) : master ? 'No charter written yet.' : ''}</p>`;
  if (master) h += `<div class="row"><input id="gchart" type="text" maxlength="200" value="${esc(g.charter || '')}" placeholder="Write the guild charter" style="flex:1;min-width:0">${btn('gcharter', 'Set', {})}</div>`;
  h += `<div class="sec">Members (${g.members.length})</div>` + g.members.slice().sort((a, b) => ['master', 'officer', 'member'].indexOf(a.rank) - ['master', 'officer', 'member'].indexOf(b.rank) || a.name.localeCompare(b.name)).map(m => {
    const self = m.id === W.charId, acts = [];
    if (master && !self) { acts.push(m.rank === 'officer' ? btn('grank', 'Make member', { id: m.id, r: 'member' }) : btn('grank', 'Make officer', { id: m.id, r: 'officer' })); acts.push(btn('grank', 'Hand over', { id: m.id, r: 'master' })); acts.push(btn('gtitle', 'Title', { id: m.id })); }
    if (!self && (master || (officer && m.rank === 'member'))) acts.push(btn('gremove', 'Remove', { id: m.id }));
    if (master && self) acts.push(btn('gtitle', 'Title', { id: m.id }));
    return `<div class="row"><span class="nm">${m.rank === 'master' ? '★ ' : m.rank === 'officer' ? '☆ ' : ''}${esc(m.name || 'Someone')}${m.title ? ', ' + esc(m.title) : ''} <small>${OW_RANK[m.rank] || ''} · ${self ? 'you' : m.on ? 'in the world' : 'away'}</small></span>${acts.join('')}</div>`; }).join('');
  if (master) h += `<div class="row"><input id="gtitle" type="text" maxlength="20" placeholder="A title, then press Title on a member" style="flex:1;min-width:0"></div>`;
  const rel = (l, k) => l.map(x => `<div class="row"><span class="nm">${esc(x.name)} [${esc(x.abbr)}]</span>${master ? btn('gend', k === 'war' ? 'End war' : 'End alliance', { g: x.id, k }) : ''}</div>`).join('');
  h += `<div class="sec">Wars (${g.wars.length})</div>` + (rel(g.wars, 'war') || '<p class="note">At peace. Members of guilds at war may fight each other anywhere, in town too, without crime.</p>');
  h += `<div class="sec">Allies (${g.allies.length})</div>` + (rel(g.allies, 'ally') || '<p class="note">No allies.</p>');
  if (g.offers.length) h += `<div class="sec">Offers</div>` + g.offers.map(o => `<div class="row"><span class="nm">${o.dir === 'in' ? (o.k === 'war' ? 'War declared by ' : 'Alliance offered by ') : (o.k === 'war' ? 'You declared war on ' : 'You offered an alliance to ')}${esc(o.name)} [${esc(o.abbr)}]</span>${master ? (o.dir === 'in' ? btn('ganswer', 'Accept', { g: o.id, k: o.k, y: 1 }, 'ac') + btn('ganswer', 'Refuse', { g: o.id, k: o.k, y: 0 }) : btn('gwithdraw', 'Withdraw', { g: o.id, k: o.k })) : ''}</div>`).join('');
  if (master) {
    h += `<div class="sec">Other guilds</div>`;
    if (!W.gdir) h += `<div class="acts">${btn('gdir', 'List the guilds', {})}</div>`;
    else h += (W.gdir.filter(x => x.id !== g.id).map(x => `<div class="row"><span class="nm">${esc(x.name)} [${esc(x.abbr)}] <small>${x.n | 0} member${x.n === 1 ? '' : 's'}</small></span>${g.wars.some(y => y.id === x.id) || g.allies.some(y => y.id === x.id) ? '' : btn('gdeclare', 'Declare war', { g: x.id, k: 'war' }) + btn('gdeclare', 'Offer alliance', { g: x.id, k: 'ally' })}</div>`).join('') || '<p class="note">No other guild yet.</p>') + `<div class="acts">${btn('gdir', 'Refresh', {})}</div>`;
  }
  h += `<div class="row"><span class="nm">Show [${esc(g.abbr)}] over my head</span>${btn('gshow', g.show ? 'On' : 'Off', { on: g.show ? 0 : 1 }, g.show ? 'on' : '')}</div>`;
  h += `<p class="note">${master || officer ? 'To invite: choose another player, press ⋯ and Invite to guild. ' : ''}There is no guild chat: speak aloud as always.</p>`;
  h += `<div class="acts">${btn('gresign', master && g.members.length > 1 ? 'Resign (the senior officer leads)' : 'Resign from the guild', {})}</div>`;
  return ['Guild', h];
}
PANELS.guildhall = owGuildPanel;
/* the bank panel online gets the guild charter (MP-08c) */
{ const bankP = PANELS.bank; PANELS.bank = () => { const r = bankP(); if (!r || !ONW || !ONW.guildOn || !ONW.counter || ONW.counter.kind !== 'bank') return r;
  const g = owGuild(), cost = (ONP && ONP.GUILD_FOUND_COST) || 5000;
  const add = g ? `<div class="sec">Guild charter</div><p class="note">You belong to ${esc(g.name)} [${esc(g.abbr)}]. ${btn('gopen', 'Guild', {})}</p>`
    : `<div class="sec">Guild charter</div><p class="note">Found a guild: its Charter Stone is kept in the bank's registry. The charter costs ${cost} gold, from your bank first, then your pack.</p><div class="row"><input id="gname" type="text" maxlength="32" placeholder="Guild name" style="flex:1;min-width:0"><input id="gabbr" type="text" maxlength="4" placeholder="ABBR" style="width:4.5em"></div><div class="acts">${btn('gfound', 'Found the guild', {}, 'ac')}</div>`
    + `<div class="sec">The guild roll</div>` + (ONW.gdir ? (ONW.gdir.map(x => `<div class="row"><span class="nm">${esc(x.name)} [${esc(x.abbr)}] <small>${x.n | 0} member${x.n === 1 ? '' : 's'}</small></span></div>`).join('') || '<p class="note">No guild is on the roll yet.</p>') : '<p class="note">Every guild\'s Charter Stone is in the registry. Ask a guildmaster or officer to invite you.</p>') + `<div class="acts">${btn('gdir', ONW.gdir ? 'Read it again' : 'Read the guild roll', {})}</div>`;   // batch 5: anyone may read the roll (The Roll of Guilds)
  return [r[0], r[1] + add, r[2]]; }; }
function owGuildAct(a, d) {
  const W = ONW, send = p => owSend('guild', p);
  if (a === 'gopen') { if (!W.guild && !W.ginv) send({ op: 'view' }); openPanel('guildhall'); return; }
  if (a === 'gfound') {
    const c = W.counter, e = P.talkTo; if (!c || c.kind !== 'bank' || !e || e.nid !== c.nid) return log('Speak to a banker to found a guild.', '#ffb070');
    const n = ($('#gname') || {}).value || '', ab = ($('#gabbr') || {}).value || '';
    if (n.trim().length < 3 || !ab.trim()) return log('Name the guild (3 to 32 letters) and give it an abbreviation (1 to 4).', '#ffb070');
    owSend('counter', { at: c.nid, op: 'charter', name: n.trim().slice(0, 64), abbr: ab.trim().slice(0, 8) }); return;
  }
  if (a === 'ginvite') { const t = P.sel; if (!t || t.kind !== 'remote') return log('Choose another player, then Invite to guild.', '#ffb070'); send({ op: 'invite', nid: t.nid }); return; }
  if (a === 'gaccept' || a === 'gdecline') { W.ginv = null; send({ op: a === 'gaccept' ? 'accept' : 'decline' }); if (!W.guild) closePanel(); else renderPanel(true); return; }
  if (a === 'gresign') { const g = owGuild(); if (!g) return; if (!(P.gResign && GT < P.gResign)) { P.gResign = GT + 4; return log(`Press Resign again to leave ${g.name}.`, '#ffb070'); } P.gResign = 0; send({ op: 'resign' }); return; }
  if (a === 'gremove') { if (d.id) send({ op: 'remove', id: d.id }); return; }
  if (a === 'grank') { if (d.id && ['member', 'officer', 'master'].includes(d.r)) { if (d.r === 'master' && !(P.gHand && P.gHand === d.id)) { P.gHand = d.id; return log('Press Hand over again to make them the guildmaster.', '#ffb070'); } P.gHand = null; send({ op: 'rank', id: d.id, rank: d.r }); } return; }
  if (a === 'gtitle') { if (d.id) send({ op: 'title', id: d.id, title: (($('#gtitle') || {}).value || '').slice(0, 40) }); return; }
  if (a === 'gcharter') { send({ op: 'charter', text: (($('#gchart') || {}).value || '').slice(0, 400) }); return; }
  if (a === 'gshow') { send({ op: 'show', on: d.on === '1' }); return; }
  if (a === 'gdir') { send({ op: 'dir' }); return; }
  const gid = Math.floor(+d.g), k = d.k === 'war' ? 'war' : 'ally'; if (!(gid > 0)) return;
  if (a === 'gdeclare') { send({ op: 'declare', g: gid, k }); return; }
  if (a === 'ganswer') { send({ op: 'answer', g: gid, k, yes: d.y === '1' }); return; }
  if (a === 'gwithdraw') { send({ op: 'withdraw', g: gid, k }); return; }
  if (a === 'gend') { send({ op: 'end', g: gid, k }); return; }
}

/* SBX-7 (server/src/world/herald.ts, docs/server/HERALD.md): pay the town's crier, at the bank, to cry a few words of yours. The bank's
   counter view carries what the server allows (herald: fees, limits, your own adverts); the page only asks (counter { op: 'herald' })
   and the server cleans the words, takes the fee and keeps every advert. Overhead speech stays the only chat: no window is added. */
const OW_HERALD_ACTS = new Set(['hdhire', 'hdcancel']);
{ const bankP = PANELS.bank; PANELS.bank = () => { const r = bankP(); const H = ONW && ONW.counter && ONW.counter.kind === 'bank' ? ONW.counter.herald : null; if (!r || !H) return r;
  const draft = ONW.hdDraft || { text: '', hours: H.hours[0] }, left = ms => ms >= 3600000 ? Math.round(ms / 3600000) + ' h' : Math.max(1, Math.round(ms / 60000)) + ' min';
  let h = `<div class="sec">Town crier</div><p class="note">${esc(H.crier)} will cry your words whenever someone is in earshot, for as long as you pay. ${H.here} of ${H.cap} adverts are out in this town. Fees come from your bank first, then your pack. Anything abusive is removed by the Game Masters, with no refund.</p>`;
  for (const m of H.mine) h += `<div class="row"><span class="nm"><small>${esc(left(m.left))} left</small> “${esc(m.text)}”</span>${btn('hdcancel', 'Call off', { id: m.id })}</div>`;
  h += `<textarea id="hdtext" rows="2" maxlength="${H.textMax}" style="width:100%;box-sizing:border-box" aria-label="Words for the crier" autocomplete="off" placeholder="${H.textMin} to ${H.textMax} characters, e.g. Fine blades at my hall, north of Mynoc">${esc(draft.text)}</textarea>`
    + `<div class="row"><select id="hdhours" aria-label="How long">${H.hours.map(x => `<option value="${x}"${x === draft.hours ? ' selected' : ''}>${x} hour${x === 1 ? '' : 's'} · ${H.fees[x]} gold</option>`).join('')}</select>${btn('hdhire', 'Hire the crier', {}, 'ac')}</div>`;
  return [r[0], r[1] + h, r[2]]; }; }
function owHeraldAct(a, d) {
  const c = ONW.counter, e = P.talkTo; if (!c || c.kind !== 'bank' || !c.herald || !e || e.nid !== c.nid) return log('Speak to a banker to hire the crier.', '#ffb070');
  if (a === 'hdcancel') { if (+d.id > 0) owSend('counter', { at: c.nid, op: 'herald', act: 'cancel', id: +d.id }); return; }
  const text = (($('#hdtext') || {}).value || '').trim(), hours = +(($('#hdhours') || {}).value || 0);
  ONW.hdDraft = { text, hours };
  if (text.length < c.herald.textMin) return log(`Give the crier at least ${c.herald.textMin} characters to cry.`, '#ffb070');
  owSend('counter', { at: c.nid, op: 'herald', act: 'hire', text: text.slice(0, 300), hours });
}

/* UOR-9b / UOR-1d (server/src/world/boards.ts, escort.ts, docs/server/BOARDS.md): the notice board at a bank and the escort journeys.
   The page asks (board { op, at }) and draws the server's answer, combat { k: 'board', town, posts, trips, rest, esc }; a journey is
   taken, paid and dropped at the bank (counter { op: 'escort', at, act }). The traveller is an ordinary townsperson body that follows
   you (owFolkEnter), and the server holds every notice, every fee and every ounce of nerve. */
const OW_BOARD_ACTS = new Set(['bdopen', 'bdpin', 'bdrm', 'bdtake', 'bdclaim', 'bddrop', 'ctpost', 'ctcancel', 'cttake', 'ctdrop', 'ctclaim', 'ctdeliver', 'ctcollect']);   // ct*: SBX-4 contracts
function owBoardNews(p) {
  const W = ONW; if (!W) return;
  if (p.k === 'escort' ? p.to || p.ph === 'ended' : p.town) BDS.to = p.k === 'escort' ? p.to || null : p.esc ? p.esc.to : null;   // where the traveller wants to go: the errand's arrow (escortBank, src/leads.js)
  if (p.k === 'escort') { if (p.msg) log(p.msg, p.ph === 'nerve' || p.ph === 'ended' ? '#ffb070' : '#ffe08a'); if (PANEL === 'board' && BDS.at) owSend('board', { op: 'read', at: BDS.at }); return; }
  if (!p.town || !Array.isArray(p.posts)) return; BDS.v = p; if (p.msg) log(p.msg, '#ffe08a');
  if (p.msg && /contract is posted/.test(p.msg)) Object.assign(BDS.cf, { reward: '', qty: '', n: '', target: '', note: '' });   // SBX-4: the form is cleared once the clerk has it
  if (PANEL === 'board') { if (p.msg && /pinned/.test(p.msg)) BDS.comp = { title: '', text: '' }; renderPanel(true); } else openPanel('board');
}
function owBoardAct(a, d) {
  if (P.ghost) return log('Ghosts cannot use the board.', '#ffb070');
  const c = P.talkTo && P.talkTo.nid && SF.BOARD.townOf({ role: P.talkTo.role, town: P.talkTo.town, name: P.talkTo.name }) ? P.talkTo : null;
  if (a === 'bdopen') { if (!c) return log('Speak to a banker to read the board.', '#ffb070'); BDS.at = c.nid; return owSend('board', { op: 'read', at: c.nid }); }
  const at = BDS.at; if (!at || !P.talkTo || P.talkTo.nid !== at) return log('Speak to a banker to use the board.', '#ffb070');
  if (a === 'bdpin') { const v = bdVals(); return owSend('board', { op: 'post', at, title: v.title.slice(0, 200), text: v.text.slice(0, 1000) }); }
  if (a === 'bdrm') return owSend('board', { op: 'remove', at, id: +d.id });
  if (a === 'bdtake') return owSend('counter', { op: 'escort', at, act: 'take', offer: String(d.o) });
  if (a === 'bdclaim') return owSend('counter', { op: 'escort', at, act: 'claim' });
  if (a === 'bddrop') return owSend('counter', { op: 'escort', at, act: 'drop' });
  /* SBX-4: contracts and bounties; the server answers with the board again (or a refusal) */
  if (a === 'ctpost') { const o = ctVals(), why = SF.CONTRACT.postRefusal(Object.assign({}, o, { town: BDS.v && BDS.v.town, gold: Infinity, target: o.target ? { red: true } : null })); if (why) return log(why, '#ffb070'); return owSend('contract', Object.assign({ op: 'post', at }, o)); }
  if (a === 'ctcollect') return owSend('contract', { op: 'collect', at });
  if (['ctcancel', 'cttake', 'ctdrop', 'ctclaim', 'ctdeliver'].includes(a)) return owSend('contract', { op: a.slice(2) === 'deliver' ? 'deliver' : a.slice(2), at, id: String(d.id) });
}

/* MP-08a (server/src/world/ignore.ts): ignoring another player's speech. The list is the server's (welcome character.ignores,
   then combat { k: 'ignore', list } after each change); the target frame's ⋯ offers Ignore / Hear again on another player, and
   Options lists everyone ignored. The server already keeps their lines from this page; chatHear drops any that still arrive. */
function owIgnoreList(l) { return Array.isArray(l) ? l.filter(e => e && typeof e.id === 'string').map(e => ({ id: e.id, name: String(e.name || '') })) : []; }
function owIgnoring(id) { return !!(ONW && ONW.ignores && id && ONW.ignores.some(e => e.id === id)); }
function owIgnore(d) { if (!ONW || !d.id) return; owSend('ignore', { op: d.op === 'remove' ? 'remove' : 'add', id: d.id }); }

/* MP-08d (server/src/world/help.ts, docs/server/HELP.md): the help menu. Page a Game Master with what the page is about (stuck,
   report a player, a bug, anything else) and a few words; the server keeps one page per character and tells you when a Game
   Master has it and when it is closed (with their reply, if they wrote one). "Help me to a town": stand still 30 s out of combat
   and the server moves you to the nearest town, once every 6 hours. Overhead speech stays the only chat: there is no chat window. */
const OW_HELP_CATS = [['stuck', 'Stuck'], ['harass', 'Report a player'], ['bug', 'Bug'], ['other', 'Other']];
const OW_HELP_ACTS = new Set(['hpopen', 'hpcat', 'hpabout', 'hpsend', 'hpcancel', 'hpstuck', 'hpstop', 'hpreport', 'gdcall', 'gdcancel', 'gdtake', 'gdgoto', 'gdreturn', 'gddone']);
function owHelp() { return ONW.help || (ONW.help = { page: undefined, cat: 'stuck', about: null, draft: '', err: '', stuckUntil: 0, sending: false }); }
function owHelpNews(p) {
  const H = owHelp(); H.err = ''; H.sending = false;
  if (p.ph === 'page') { H.page = p.page || null; if (p.page) { H.draft = ''; H.about = null; } }
  else if (p.ph === 'stuck') { H.stuckUntil = performance.now() + (p.left || 30) * 1000; clearInterval(H.tick); H.tick = setInterval(() => { if (!ONW || !H.stuckUntil || performance.now() > H.stuckUntil + 3000) { clearInterval(H.tick); return; } if (PANEL === 'helppage') renderPanel(true); }, 1000); }   // the countdown
  else if (p.ph === 'stopped' || p.ph === 'sent') H.stuckUntil = 0;
  else if (p.ph === 'claimed') H.page = p.page || (H.page ? Object.assign({}, H.page, { status: 'claimed' }) : H.page);
  else if (p.ph === 'closed') H.page = null;
  if (p.msg) log(p.msg, p.ph === 'stopped' ? '#ffb070' : '#9fd0ff');
  if (p.reply) log('Game Master: ' + p.reply, '#ffd27a');   // the GM's words in the journal
  if (PANEL === 'helppage') renderPanel(true);
}
function owHelpPanel() {
  if (!ONW) return null;
  const H = owHelp(), stuckLeft = H.stuckUntil ? Math.max(0, Math.ceil((H.stuckUntil - performance.now()) / 1000)) : 0;
  let h = H.err ? `<p class="note" style="color:#ffb070" role="alert">${esc(H.err)}</p>` : '';
  h += owGuideHtml();   // UOR-9c: ask a guide (Greenhands), or answer a call (guides)
  h += '<div class="sec">I am stuck</div>';
  h += stuckLeft ? `<p class="note">Stand still: you will be helped to the nearest town in ${stuckLeft} s.</p>${btn('hpstop', 'Stay here')}`
    : `<p class="note">Stand still for ${P_HELP().wait} seconds, out of combat and not a criminal, and you will be helped to the nearest town (from a dungeon level: Abeerdoom). Once every ${P_HELP().hours} hours.</p>${btn('hpstuck', 'Help me to a town', {}, 'ac')}`;
  h += '<div class="sec">Page a Game Master</div>';
  if (H.page === undefined) h += '<p class="note">Asking the help desk…</p>';
  else if (H.page) {
    const c = (OW_HELP_CATS.find(x => x[0] === H.page.cat) || [0, 'Page'])[1];
    h += `<div class="row"><span class="nm">${esc(c)}${H.page.about ? ' · ' + esc(H.page.about) : ''}<br><span class="note">${H.page.status === 'claimed' ? 'A Game Master has your page.' : 'Waiting for a Game Master. Keep playing: you will be told.'}</span></span>${btn('hpcancel', 'Withdraw')}</div>`;
  } else {
    h += `<div class="seg" role="group" style="flex-wrap:wrap">${OW_HELP_CATS.map(([v, l]) => btn('hpcat', l, { v }, H.cat === v ? 'ac' : '')).join('')}</div>`;
    if (H.cat === 'harass') {
      const near = [...ONW.remotes.values()].filter(e => e.kind === 'remote' && e.characterId).sort((a, b) => dist(a, P) - dist(b, P)).slice(0, 12);
      h += '<p class="note">Who? Choose a player near you, or describe them below.</p>' + (near.length ? near.map(e => `<div class="row"><span class="nm">${esc(e.name)}</span><span class="v">${dist(e, P).toFixed(0)} m</span>${btn('hpabout', H.about === e.characterId ? 'Chosen' : 'Choose', { id: e.characterId }, H.about === e.characterId ? 'ac' : '')}</div>`).join('') : '<p class="note">Nobody is near you.</p>');
      h += '<p class="note">What was said near you in the last few minutes goes with a report: only lines you saw.</p>';
    }
    h += `<textarea id="hptext" maxlength="${ONP.HELP_TEXT_MAX}" rows="4" placeholder="${H.cat === 'stuck' ? 'Where are you, and what happened? (optional)' : 'What is wrong? A few words.'}" style="width:100%;box-sizing:border-box;background:#140d08;border:1px solid #6f5631;color:#efe2c4;border-radius:5px;font:inherit;padding:6px;margin:6px 0">${esc(H.draft)}</textarea>`;
    h += `<div class="acts">${btn('hpsend', H.sending ? 'Sending…' : 'Send page', {}, 'ac')}</div><p class="note">One page at a time. A Game Master sees your name, where you stand and who is near.</p>`;
  }
  h += `<div class="sec">Discord</div><p class="note">Questions, ideas, or people to play with.</p>${sfDiscordHtml()}`;
  return ['Help', h];
}
/* UOR-9c (server/src/world/guides.ts, docs/server/GUIDES.md): Greenhand guides, the era's companion programme. A Greenhand asks for
   a guide in a few words; every guide in the realm sees the call in this window and one takes it. The guide may step once to the
   Greenhand's side and back within ten minutes. The server sends the whole state each time (combat { k: 'guide', ph: 'state' }). */
const OW_GUIDE_ACTS = new Set(['gdcall', 'gdcancel', 'gdtake', 'gdgoto', 'gdreturn', 'gddone']);
function owGuide() { return ONW.guide || (ONW.guide = { me: false, call: null, held: null, calls: [], back: 0, backAt: 0, guides: 0, draft: '', err: '', sending: false }); }
function owGuideMe() { return !!(ONW && ONW.guideMe); }
function owGuideNews(p) {
  const G = owGuide(); G.err = ''; G.sending = false;
  if (p.ph === 'state') { G.me = !!p.me; G.call = p.call || null; G.held = p.held || null; G.calls = Array.isArray(p.calls) ? p.calls : []; G.back = p.back || 0; G.backAt = performance.now(); G.guides = p.guides || 0; if (p.call) G.draft = ''; }
  else if (p.ph === 'appointed' || p.ph === 'revoked') { ONW.guideMe = p.ph === 'appointed'; owSend('guide', { op: 'status' }); }
  if (p.msg) log(p.msg, '#9fe0a8');
  if (PANEL === 'helppage') renderPanel(true);
}
/* "140 m north-east": the way to a point on screen terms (north is up-right on the turned map, so the words follow the world) */
function owGuideWay(at) {
  if (!at) return ''; const t = howFar(at[0], at[1]); if (!/ m$/.test(t)) return t;   // in a dungeon, or you are: its name
  const a = storeyOf(at[0], at[1]), q = a ? storeyHostPt(a, at[0], at[1]) : { x: at[0], y: at[1] }, v = viewPos(), dx = q.x - v.x, dy = q.y - v.y, d = Math.hypot(dx, dy); if (d < 3) return 'beside you';
  const dirs = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  return Math.round(d) + ' m ' + dirs[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
}
function owGuideHtml() {
  const G = owGuide(); let h = G.err ? `<p class="note" style="color:#ffb070" role="alert">${esc(G.err)}</p>` : '';
  const mins = s => Math.max(1, Math.ceil(s / 60)) + ' min';
  if (ghActive()) {
    h += '<div class="sec">Ask a guide</div>';
    if (G.call) h += `<div class="row"><span class="nm">${G.call.status === 'coming' ? esc(G.call.guide || 'A guide') + ' is on the way.' : 'Waiting for a guide…'}<br><span class="note">Your call ends in ${mins(G.call.left)}.</span></span>${btn('gdcancel', 'Withdraw')}</div>`;
    else h += `<p class="note">Guides are experienced players a Game Master trusts. Ask one for a hand: where to train, how to earn gold, a way back to town. A call waits a quarter of an hour.</p>
      <input id="gdtext" maxlength="${ONP.GUIDE_TEXT_MAX || 120}" placeholder="What do you need? (optional)" value="${esc(G.draft)}" style="width:100%;box-sizing:border-box;background:#140d08;border:1px solid #6f5631;color:#efe2c4;border-radius:5px;font:inherit;padding:6px;margin:6px 0">
      <div class="acts">${btn('gdcall', G.sending ? 'Calling…' : 'Call a guide', {}, 'ac')}</div><p class="note">The guide who answers sees your name and where you stand.</p>`;
  }
  if (G.me) {
    h += '<div class="sec">Guide: Greenhands calling</div>';
    if (G.held) h += `<div class="row"><span class="nm">You guide <b>${esc(G.held.name)}</b>${G.held.near ? ' near ' + esc(G.held.near) : ''}${G.held.at ? ' · ' + esc(owGuideWay(G.held.at)) : ''}${G.held.text ? '<br><span class="note">“' + esc(G.held.text) + '”</span>' : ''}</span></div><div class="acts">${G.held.went ? '' : btn('gdgoto', 'Step to their side', {}, 'ac')}${btn('gddone', 'Finish')}</div>`;
    const back = G.back ? Math.max(0, G.back - Math.floor((performance.now() - G.backAt) / 1000)) : 0;
    if (back) h += `<div class="acts">${btn('gdreturn', 'Step back to where I was')}</div><p class="note">You can step back for ${mins(back)}.</p>`;
    const list = G.calls.filter(c => !G.held || c.id !== G.held.id);
    h += list.length ? list.map(c => `<div class="row"><span class="nm">${esc(c.name)}${c.near ? ' <span class="note">near ' + esc(c.near) + '</span>' : ''}${c.text ? '<br><span class="note">“' + esc(c.text) + '”</span>' : ''}</span>${c.taken ? '<span class="v">taken</span>' : G.held ? '' : btn('gdtake', 'Answer', { id: c.id }, 'ac')}</div>`).join('') : '<p class="note">No Greenhand is calling right now. You will be told in your journal when one does.</p>';
    h += '<p class="note">Step to a Greenhand once per call (out of combat, never into a dungeon level, an upper floor, a deck or someone else\'s house), and back within ten minutes. Your steps are recorded for the Game Masters.</p>';
  }
  return h;
}
function owGuideAct(a, d) {
  const G = owGuide(), el = $('#gdtext'); if (el) G.draft = el.value;
  if (a === 'gdcall') { if (G.sending) return; G.sending = true; owSend('guide', { op: 'call', text: (G.draft || '').trim().slice(0, ONP.GUIDE_TEXT_MAX || 120) }); return renderPanel(true); }
  if (a === 'gdcancel') return owSend('guide', { op: 'cancel' });
  if (a === 'gdtake') return owSend('guide', { op: 'take', id: +d.id });
  if (a === 'gdgoto') return owSend('guide', { op: 'goto' });
  if (a === 'gdreturn') return owSend('guide', { op: 'return' });
  if (a === 'gddone') return owSend('guide', { op: 'done' });
}
const P_HELP = () => ({ wait: ONP.HELP_STUCK_WAIT || 30, hours: ONP.HELP_STUCK_HOURS || 6 });
PANELS.helppage = owHelpPanel;
function owHelpOpen(about) {
  const H = owHelp(); H.err = '';
  if (about) { H.cat = 'harass'; H.about = about; }
  owSend('help', { op: 'status' }); owSend('guide', { op: 'status' });
  uiOpen('helppage');
}
function owHelpAct(a, d) {
  if (OW_GUIDE_ACTS.has(a)) return owGuideAct(a, d);   // UOR-9c
  const H = owHelp(), el = $('#hptext'); if (el) H.draft = el.value;
  if (a === 'hpopen') return owHelpOpen(null);
  if (a === 'hpreport') return owHelpOpen(d.id || null);
  if (a === 'hpcat') { H.cat = d.v; if (d.v !== 'harass') H.about = null; H.err = ''; return renderPanel(true); }
  if (a === 'hpabout') { H.about = H.about === d.id ? null : d.id; return renderPanel(true); }
  if (a === 'hpcancel') return owSend('help', { op: 'cancel' });
  if (a === 'hpstuck') return owSend('help', { op: 'stuck' });
  if (a === 'hpstop') return owSend('help', { op: 'stop' });
  if (a === 'hpsend') {
    if (H.sending) return; const text = (H.draft || '').trim().slice(0, ONP.HELP_TEXT_MAX);
    if (H.cat !== 'stuck' && text.length < 8) { H.err = 'Say in a few words what is wrong.'; return renderPanel(true); }
    H.sending = true; owSend('help', Object.assign({ op: 'page', cat: H.cat, text }, H.cat === 'harass' && H.about ? { about: H.about } : {})); renderPanel(true);
  }
}
/* MP-05-03b: the hotbar is the server's: a slot as the protocol takes it, and the whole bar sent when it changed (checked each second) */
function owSlotNorm(s) {
  if (s && s.k === 'eq') return typeof s.id === 'string' && /^[a-z0-9_.]{1,40}$/.test(s.id) && typeof s.ref === 'string' && EQ_UUID.test(s.ref) ? { k: 'eq', id: s.id, ref: s.ref } : null;   // controls C7: one item, by the server's id
  return s && (s.k === 'item' || s.k === 'spell' || s.k === 'act') && typeof s.id === 'string' && /^[a-z0-9_.]{1,40}$/.test(s.id) ? { k: s.k, id: s.id } : null;
}
function owHotbarSlots() {   // the main bar's twelve always; the extra bars' slots (13-48) only up to the last one in use
  const slots = (P.hotbar || []).slice(0, ONP.HOTBAR_SLOTS || 12).map(owSlotNorm); while (slots.length > 12 && !slots[slots.length - 1]) slots.pop(); return slots;
}
const owSkillLocks = () => Object.fromEntries(Object.keys(P.skills).map(k => [k, P.skills[k].lock || 'raise']));
function owHotbarSync() {
  const slots = owHotbarSlots(), j = JSON.stringify(slots), L = P.statLocks || SF.STATS.newLocks(), lj = [L.str, L.dex, L.int].join();
  const sk = owSkillLocks(), ch = Object.keys(sk).filter(k => sk[k] !== (ONW.skSent || {})[k]);   // the skill locks the player changed
  if (j === ONW.hbSent && lj === ONW.lkSent && !ch.length) return;
  const m = { slots }; if (lj !== ONW.lkSent) m.locks = { str: L.str, dex: L.dex, int: L.int };   // the attribute locks go with the bar when the player changed one
  if (ch.length) m.skills = Object.fromEntries(ch.map(k => [k, sk[k]]));
  if (owSend('hotbar', m)) { ONW.hbSent = j; ONW.lkSent = lj; ONW.skSent = sk; }
}
function owBandOther() {
  if (P.sel && P.sel.kind === 'pet' && !P.sel.gone && ONW.pets) return owPetCare('vet');   // game.js patientState: a pet is a patient too
  const s = P.sel, t = s && (s.kind === 'remote' || s.road) && s.nid && !s.gone ? s : null;   // controls stage 1: only the player you chose, never the nearest stranger
  if (!t) { log('Select another player or a player ghost first, then press Bandage other.', '#ffb070'); return; }
  P.sel = t; owUse('bandage', null, t.nid);
}
function owUseSlot(i) { const s = P.hotbar[i]; if (!s) { try { uiOpen('bag'); } catch (e) { } return; } return owRunEntry(s); }
/* one hotbar-style entry { k, id } online: what a slot, a bound key and a controller button all run (src/keys.js inputOnline) */
function owRunEntry(s) {
  if (s.k === 'eq') return eqRunEntry(s);   // controls C7: the server's equip command for this very item (src/equipslots.js)
  if (s.k === 'item' && (s.id === 'bandage' || SF.CONSUMABLES[s.id] || (SF.ITEMS[s.id] && SF.ITEMS[s.id].use === 'eat'))) return owUse(s.id);
  if (s.k === 'act' && s.id === 'bandother') return owBandOther();
  if (s.k === 'act' && s.id === 'tame' && ONW.pets) return owTame();   // MP-05-07
  if (s.k === 'act' && ONW.pets && OW_PET_CARE.has(s.id)) return owPetCare(s.id);   // MP-05-07b
  if (s.k === 'act' && ONW.chests && OW_DEVICE_ABIL.has(s.id)) return owDeviceAbil(s.id);   // MP-05-09c
  if (s.k === 'act' && ONW.stealth && OW_HIDE_ABIL[s.id]) return owHide(OW_HIDE_ABIL[s.id]);   // MP-05-08a
  if (s.k === 'act' && ONW.lore && OW_LORE_ABIL.has(s.id)) return owLore(s.id);   // MP-05-08d
  if (s.k === 'act' && ONW.track && s.id === 'track') return owTrackOpen();   // UOR-1e
  if (s.k === 'act' && ONW.bard && OW_BARD_ABIL[s.id]) return owBard(OW_BARD_ABIL[s.id]);   // MP-05-08c
  if (s.k === 'act' && ONW.theft && OW_THIEF_ABIL[s.id]) return owThief(OW_THIEF_ABIL[s.id]);   // MP-05-08b
  if (s.k === 'act' && ONW.chests && s.id === 'dig') return owDig();   // MP-05-09f
  if (s.k === 'act' && ONW.gather && s.id === 'camp') return owCamp();   // MP-05-05b
  if (s.k === 'act' && ONW.magic && s.id === 'meditate') return owMeditate();   // MP-05-06b
  if (s.k === 'act' && ONW.items && s.id === 'poison') return ABIL.poison.fn();   // the Poisoning panel
  if (s.k === 'act' && ONW.craft && (s.id === 'draw' || s.id === 'scribe')) return owCraftAct('abil', s);   // Cartography and Inscription
  if (s.k === 'spell' && ONW.magic) return castSlot(s.id);   // MP-05-06: the server prepares it (magic.js castSlot -> owCast)
  if (s.k === 'act' && s.id === 'ride' && ONW.pets) return rideToggle();   // UOR-5c
  log('Not available online yet: ' + (s.k === 'act' && typeof ABIL !== 'undefined' && ABIL[s.id] ? ABIL[s.id].n : 'that action') + '.', '#ffb070');
}
/* what the server says about a use: the line to show, numbers over heads, a potion's cooldown, being fed or poisoned */
/* your own bandage while the server works it (P.bandage, as offline): the bar under your feet, the lit slot, the hands at work and the
   Greenhand's help line all read it. Without it nothing showed for the 15 seconds, and the help line went on asking for the bandage that was
   already going on. a: somebody else's hands. A bandage that is never answered (a lost line, a reconnect) ends by itself (onlineStep) */
function owBandNews(p, t) {
  if (p.id !== 'bandage' || p.a) return;
  if (p.ph === 'begin') { const e = t || { name: 'your patient' }, dur = Number.isFinite(p.dur) && p.dur > 0 ? p.dur : SF.firstAidTime(p.kind === 'cure' || p.kind === 'res' ? p.kind : 'heal', e === P); P.bandage = { e, self: e === P, kind: p.kind === 'cure' || p.kind === 'res' ? p.kind : 'heal', t0: GT, t1: GT + dur, slips: 0 }; }
  else if (p.ph === 'slip') { if (P.bandage) P.bandage.slips = p.slips || P.bandage.slips + 1; }
  else if (p.ph === 'done') P.bandage = null;
}
function owUseNews(p, a, t) {
  owBandNews(p, t);
  if (p.ph === 'begin') { try { snd(p.id === 'bandage' ? 'item.bandage' : 'item.drink', { key: 'P' }); } catch (e) { } }
  if (p.ph === 'done' && p.id !== 'bandage' && p.id !== 'poison') { const c = SF.CONSUMABLES[p.id]; if (c) { try { VFX.drink(P, SF_DRINK(c)); } catch (e) { } P.cd = P.cd || {}; P.cd[c.fam] = GT + (p.cd || c.cd); P.consumeGap = GT + SF.CONSUME_GAP; } try { snd(SF.ITEMS[p.id] && SF.ITEMS[p.id].use === 'eat' ? 'item.eat' : 'item.drink', { key: 'P' }); } catch (e) { } }
  if (p.fed) P.fed = GT + p.fed;
  if (p.ph === 'poisoned') P.poison = { tier: p.tier || 1 };
  if (p.ph === 'poisonfades') P.poison = null;
  if (p.ph === 'slip') floater(P.x, P.y, 'fingers slip', '#ffcf7a');
  if (p.msg) log(p.msg, /fail|wasted|needs|gone|no longer|died|slip|strange|before you/.test(p.msg) ? '#ffb070' : '#9fe0a8');
  refreshHud();
}
/* ground items (src/rules.js SF.GROUND): a lone thing on the ground is picked up whole; the server checks reach and rights as for any take */
function owPickUp(e) {
  if (P.ghost) return log('Ghosts cannot handle items.', '#ffb070');
  if (dist(e, P) > 2.2) return log('Walk next to it to pick it up.');
  owItemCmd('takeall', { from: e.nid }); try { snd('loot.rummage'); } catch (x) { }
}
/* a player's tap, click or Interact on remains: one thing lying alone is picked up at once (ground items, owner 2026-12-19), anything else opens;
   owOpenRemains stays the plain open (the loot window), for one-thing piles too */
function owTouchRemains(e) { return typeof groundOne === 'function' && groundOne(e) ? owPickUp(e) : owOpenRemains(e); }
/* tapping remains beside you opens them (the server checks the distance and ownership when you look inside, and again when you take) */
function owOpenRemains(e) {
  if (P.ghost) return log('Ghosts cannot handle items.', '#ffb070');
  if (dist(e, P) > 2.2) return log('Walk next to the remains to loot them.');
  // full loot (the PvP law): anyone may open another character's body; the server says if taking from it is a crime
  ONW.opening = e.nid; owItemCmd('open', { from: e.nid });   // MP-03-03: the server shows what lies inside (owRemainsItems opens the window)
}
/* ---------- dungeon devices online (MP-05-09b): chests, their traps, the mimics, Liar's Keep's levers ----------
   The server keeps them: the client asks with chest { op: 'open', x, y } and lever { i }, shows the pick's progress, opens the
   loot window when the server shows what lies in the chest, and walks on the tiles the server says a device changed. */
function owDevice() {
  if (owFixtureUse()) return true;   // MP-05-09d: a hoard, tomb, shrine, cage or bowl first (they wrap the chest rules offline)
  const levers = typeof LK !== 'undefined' ? LK.levers : [];
  const li = levers.findIndex(l => Math.hypot(l.x - P.x, l.y - P.y) <= 1.8);
  if (li >= 0) { if (LK.open[levers[li].zone]) log('The lever is thrown. The false wall stands open.', '#e8d8b0'); else owSend('lever', { i: li }); return true; }
  let c = null, bd = 2; for (const o of CHESTS.values()) { const d = Math.hypot(o.x + .5 - P.x, o.y + .5 - P.y); if (d <= bd) { bd = d; c = o; } }
  if (!c) return false;
  if (!c.open && !c.mimic && !(c.unsealed > GT) && !SF.count(P.pack, 'lockpick') && c.trapSeen && c.trap) { log(`A locked and trapped chest (trap ${c.trap}). Remove Trap, then pick the lock.`, '#ffb070'); return true; }   // MP-05-09c
  if (!c.open && !c.mimic && !(c.unsealed > GT) && !SF.count(P.pack, 'lockpick')) { log(`A locked chest (difficulty ${SF.CHEST_DIFF[c.tier]}). You need lockpicks.`, '#ffb070'); return true; }
  owSend('chest', { op: 'open', x: c.x, y: c.y }); return true;
}
/* ---------- dungeon fixtures online (MP-05-09d): Gilt Maw's hoards, Sorrowstone's tombs and shrines, Wyrmhold's cages and bowls ----------
   The server keeps which stand used and pays what they hold; the page asks with fixture { i } (an index into the same list the
   export made, onFixtureObjs), draws each one's state with the dungeon's own art and writes the dungeon's own log lines. */
const OW_FX_REACH = { shrine: 1.9, cage: 1.9, hoard: 1.8, tomb: 2.0, bowl: 1.7 };   // srInteract and whInteract try the shrine and the cage first
function owFxList() { if (!ONW) return onFixtureObjs(); if (!ONW.fx) ONW.fx = onFixtureObjs(); return ONW.fx; }
function owFxSet(i, used) {
  const e = owFxList()[i]; if (!e) return; const [k, o] = e; o.back = used ? Infinity : 0;   // the offline refills never run on it: the server says when it is back
  if (k === 'hoard') { o.taken = used ? 1 : 0; o.p.taken = o.taken; gmHoardArt(o.p); }
  else if (k === 'tomb') { o.open = used ? 1 : 0; srTombArt(o); }
  else if (k === 'shrine') { o.lit = used ? 0 : 1; srShrineArt(o); }
  else if (k === 'cage') { o.freed = used ? 1 : 0; whCageArt(o); }
  else if (k === 'bowl') { o.taken = used ? 1 : 0; whBowlArt(o); }
}
function owFixtures(used) { if (!Array.isArray(used)) return; const u = new Set(used); owFxList().forEach((e, i) => owFxSet(i, u.has(i))); }
function owFixtureUse() {
  if (P.ghost) return false; const list = owFxList(); let best = -1;
  for (const k of Object.keys(OW_FX_REACH)) { let bd = OW_FX_REACH[k]; list.forEach(([kk, o], i) => { if (kk !== k) return; const d = Math.hypot(o.x - P.x, o.y - P.y); if (d <= bd) { bd = d; best = i; } }); if (best >= 0) break; }
  if (best < 0) return false;
  if (GT < (ONW.fxAsk || 0)) return true; ONW.fxAsk = GT + .5;
  owSend('fixture', { i: best }); return true;
}
const OW_FX_NAME = id => SF.ITEMS[id] ? SF.ITEMS[id].n.toLowerCase() : id;
function owFixtureMsg(p) {
  const e = owFxList()[p.i];
  if (p.k === 'state') { owFxSet(p.i, !!p.used); return; }
  if (p.k === 'empty') { owFxSet(p.i, true); log(p.msg || 'There is nothing left here.', '#c8c0b0'); return; }
  if (!e) return; const [k, o] = e;
  if (p.k === 'prayed') { try { snd('magic.heal'); } catch (x) { } floater(P.x, P.y, 'consoled', '#ffe8b0');
    log(p.was ? 'You light a candle for the dead you disturbed. The grief lifts, and with it your shame.' : 'You light a candle for the dead. Warmth returns to your limbs.', '#ffe8b0'); return; }
  if (p.k !== 'took') return;
  const goods = Array.isArray(p.goods) ? p.goods : [], gold = +p.gold || 0;
  if (gold) floater(o.x, o.y, '+' + gold + ' gold', '#ffe08a');
  try { snd(k === 'cage' ? 'door.iron.open' : 'loot.coin'); } catch (x) { }
  if (k === 'hoard') log(`You scoop ${gold} gold from the hoard.`, '#ffe08a');
  else if (k === 'tomb') { const [g, r] = goods; log(`You push the lid aside and take the grave goods: ${gold} gold${g ? ` and ${g[1]} ${OW_FX_NAME(g[0])}` : ''}${r ? ', ' + OW_FX_NAME(r[0]) : ''}.`, '#e8e0c8'); }
  else if (k === 'cage') { const g = goods[0]; log(`You wrench the cage open. "Bless you, bless you. Take this, I hid it from them." (${gold} gold${g ? ` and ${g[1]} ${OW_FX_NAME(g[0])}` : ''}) The captive runs for the stairs.`, '#e8e0c8'); }
  else if (k === 'bowl') log(`You tip the offering bowl into your pack: ${gold} gold. The air goes hot and red.`, '#e8e0c8');
  if (p.left) log('Your pack is full. What it could not hold is left on the ground.', '#ffb070');
  if (k === 'hoard' && p.curse) { floater(P.x, P.y, 'cursed', '#b8e04a'); log('The Maw remembers every coin you take. Your blood burns with its venom.', '#b8e04a'); }
  else if (k === 'hoard' && p.warn) log('A cold weight settles on you: the Maw has noticed. Take no more from this level.', '#e8d8b0');
  if (k === 'tomb' && p.mourn) log('A pale shape gathers out of the cold air, keening for the dead you robbed.', '#d8ecff');
  else if (k === 'tomb' && p.warn) log('Shame settles on you like grave dust. The dead here will not forgive another theft.', '#c8d0d8');
}
/* what everyone in view sees: the creatures a fixture called ([nid, type], their first words the dungeon's own; a creature
   just made arrives with the next actor.enter, so the words wait a moment for it) */
function owFixtureSeen(p) {
  const e = owFxList()[p.i]; if (!e) return; const [k] = e, me = owEnt(p.by) === P, woke = (Array.isArray(p.woke) ? p.woke : []).filter(w => Array.isArray(w));
  const SAY = { hoard: '*the coins heave*', tomb: '*the dead stir*', cage: '*An offering escapes!*', bowl: '*WHO STEALS THE TITHE*' };
  woke.forEach(([nid, type], j) => { const line = k === 'tomb' && type === 'pale_wraith' ? '*a long, low wail*' : k === 'cage' && j ? '' : SAY[k];
    if (line) TIMERS.push({ t: GT + .3, fn: () => { const m = owEnt(nid); if (m) say(m, line); } }); });
  if (!me || !woke.length) return;
  try { snd('combat.warn'); } catch (x) { }
  const type = woke[0][1], n = MON[type] ? MON[type].n : 'creature';
  if (k === 'hoard') log(`Something under the gold uncoils: a ${n}!`, '#ff8a6a');
  else if (k === 'tomb' && type !== 'pale_wraith') log(`Its sleeper rises: a ${n}!`, '#ff8a6a');
  else if (k === 'cage') log('Somewhere a bell clangs. The Tithe is coming.', '#ff8a6a');
  else if (k === 'bowl') log('A bound daemon tears out of the air to collect the debt!', '#ff6a4a');
}
/* MP-05-09c: Detect Hidden, Remove Trap and Lockpicking from the Abilities page, the Skills page or a hotbar slot (game.js ABIL
   detect / untrap / picklock): the server times the work and rolls the skill; online they work on the world's chests only */
const OW_DEVICE_ABIL = new Set(['detect', 'untrap', 'picklock', 'trap']);
function owDeviceAbil(id) {
  if (P.ghost) return log('Ghosts cannot do that.', '#ffb070');
  if (id === 'detect') return owSend('chest', { op: 'search' });
  if (id === 'trap') return owSend('chest', { op: 'snare' });
  if (id === 'untrap') { const sn = owSnareNear(); if (sn) return owSend('chest', { op: 'unsnare', id: sn.nid }); }
  let c = null, bd = 2; for (const o of CHESTS.values()) { const d = Math.hypot(o.x + .5 - P.x, o.y + .5 - P.y); if (d <= bd) { bd = d; c = o; } }
  const box = k => ONW.locks && P.pack.items.find(i => i && i.sid && (k === 'pick' ? i.id === 'lockbox' && i.locked : i.id === 'trapbox' && i.armed));   // UOR-1e: game.js lockUse / untrapUse fall back to a box in the pack
  if (id === 'untrap') { if (!c || c.open) { const b = box('untrap'); if (b) return owSend('lock', { op: 'untrap', item: b.sid }); return log('There is no known trap here.', '#ffb070'); } return owSend('chest', { op: 'untrap', x: c.x, y: c.y }); }
  if (!c) { const b = box('pick'); if (b) return owSend('lock', { op: 'pick', item: b.sid }); return log('Stand at a locked chest, or carry a locked tinker\'s lockbox.', '#ffb070'); }
  if (c.open) return log('That chest is already open.', '#ffb070');
  owDevice();
}
/* ---------- UOR-1e: Tracking (server/src/world/tracking.ts). The server checks the skill and lists who is near; the game's own
   Tracking panel draws the list, and a followed trail moves the game's arrow (trackUpdate) to where the server says it is. */
function owTrackOpen() { if (P.ghost) return log('Ghosts cannot do that.', '#ffb070'); TRACKUI = null; openPanel('track'); }
function owTrackFollow(i) { const e = TRACKUI && TRACKUI.list[+i]; if (e && e.nid) owSend('track', { op: 'follow', nid: e.nid }); }
function owTrackNews(p) {
  if (p.ph === 'list') {
    if (!p.list || !p.list.length) { TRACKUI = null; try { closePanel(); } catch (e) { } return log(p.msg || 'You see no evidence of those in the area.', '#a8a8a8'); }
    TRACKUI = { kind: p.kind, list: p.list.map(o => ({ nid: o.nid, name: o.name, x: o.x, y: o.y, online: true })) };
    try { if (PANEL === 'track') renderPanel(); else openPanel('track'); } catch (e) { } return;
  }
  if (p.ph === 'trail') {
    const live = owEnt(p.nid), prev = P.trackT && P.trackT.online && P.trackT.nid === p.nid && P.trackT.e.trail ? P.trackT.e : null;
    const e = live && live !== P ? live : Object.assign(prev || { trail: true }, { x: p.x, y: p.y, name: p.name });   // out of view: a marker where the server says the trail leads
    P.trackT = { e, nid: p.nid, online: true, until: Infinity, range: Infinity };
    if (p.msg) { try { closePanel(); } catch (x) { } log(p.msg, '#9fd0ff'); }
    return;
  }
  if (p.ph === 'cold' || p.ph === 'stop') { P.trackT = null; TRACKS = null; if (p.msg) log(p.msg, '#a8a8a8'); }
}
/* ---------- UOR-1e: lockboxes, keys and practice boxes (server/src/world/locks.ts on shared/locks.js). The backpack's buttons ask;
   the server opens, locks, picks and disarms, and the box's new state comes back with the inventory. */
const OW_LOCK_K = { picklock: 'pick', lockup: 'lock', unlock: 'unlock', arm: 'arm', untrap: 'untrap' };
function owLockItem(k, u) { if (P.ghost) return log('Ghosts cannot handle items.', '#ffb070'); const sid = owSidOf(u); if (!sid) return log('That item is gone.', '#ffb070'); try { closePanel(); } catch (e) { } owSend('lock', { op: OW_LOCK_K[k], item: sid }); }
function owLockNews(p) {
  if (p.ph === 'begin') { P.task = { kind: 'owlock', online: true, label: p.op === 'pick' ? 'Picking lock' : 'Disarming', t0: GT, t1: GT + (p.dur || 2), still: true, x0: P.x, y0: P.y }; if (p.op === 'pick') try { snd('lock.pick', { key: 'P' }); } catch (e) { } return; }
  if (P.task && P.task.kind === 'owlock') P.task = null;
  try { if (p.sprung) snd('trap.spring', { key: 'P' }); else if (p.ok && p.op !== 'arm' && p.op !== 'untrap') snd('door.unlock', { key: 'P', gain: p.op === 'pick' ? 1 : .5 }); } catch (e) { }
  if (p.msg) log(p.msg, p.sprung ? '#ff8a6a' : !p.ok ? '#a8a8a8' : p.op === 'untrap' ? '#7ee08a' : p.op === 'pick' || p.op === 'unlock' ? '#ffe08a' : '#e8d8b0');
}
/* ---------- MP-05-08a: Hiding and Stealth (server/src/world/stealth.ts). The server hides you, spends your quiet steps and
   reveals you; state.you says whether you are hidden (owVitals), combat { k: 'hide' } says why. */
const OW_HIDE_ABIL = { hide: 'hide', stealth: 'stealth' }, OW_HIDE_SKILL = { hiding: 'hide', stealth: 'stealth' };
/* ---------- MP-05-08c: the bard's songs (server/src/world/bard.ts). The server checks Musicianship and the bardic skill, calms,
   lures and provokes its creatures; the page picks the creatures and shows what it is told. */
const OW_BARD_ABIL = { play: 'play', peace: 'peace', entice: 'entice', provoke: 'provoke', discordance: 'discord' }, OW_BARD_SKILL = { musicianship: 'play', peacemaking: 'peace', enticement: 'entice', provocation: 'provoke' };
const owWildMon = e => e.kind === 'mon' && e.online && !e.ownedBy && alive(e) && !(MON[e.type] && MON[e.type].boss);
function owBard(op) {
  if (P.ghost) return log('Ghosts cannot do that.', '#ffb070');
  if (!SF.count(P.pack, 'lute')) return log('You need an instrument (a reed lute from the provisioner).', '#ffb070');
  if (op === 'play' || op === 'peace') return owSend('bard', { op });
  if (op === 'entice') return pickTarget('Tap the creature to lure.', owWildMon, m => owSend('bard', { op, nid: m.nid }));
  if (op === 'discord') return pickTarget('Tap the creature to unsettle.', e => e.kind === 'mon' && e.online && !e.ownedBy && alive(e), m => owSend('bard', { op, nid: m.nid }));   // SBX-15: a boss too
  pickTarget('Tap the creature to provoke.', owWildMon, a => pickTarget(`Tap the creature to set the ${(MON[a.type] || {}).n || 'creature'} against.`, e => owWildMon(e) && e !== a, b => owSend('bard', { op, nid: a.nid, nid2: b.nid }), false), false);
}
function owSongNews(p) {
  if (p.k === 'bard') { if (p.msg) log(p.msg, !p.ok ? (p.op === 'provoke' ? '#ff8a6a' : '#a8a8a8') : p.op === 'provoke' ? '#ff9a6a' : p.op === 'play' || p.op === 'entice' ? '#c8e0ff' : p.op === 'discord' ? '#d8a0ff' : '#9fd0ff'); return; }
  const a = owEnt(p.a); if (!a) return;
  try { sndAt(p.op === 'provoke' ? 'bard.provoke' : p.op === 'entice' || p.op === 'discord' ? 'bard.discord' : 'bard.lullaby', a, { gain: p.op === 'play' ? .6 : 1 }); } catch (e) { }
  if (!p.ok) return;
  if (p.op === 'peace') { FX.push({ k: 'ring', x: a.x, y: a.y, c: '#9fd0ff', t0: GT, dur: 1 }); for (const n of p.mons || []) { const m = owEnt(n); if (m) floater(m.x, m.y, 'calmed', '#9fd0ff'); } if (a === P) P.armed = false; }
  else if (p.op === 'entice') { const m = owEnt(p.t); if (m) floater(m.x, m.y, 'enticed', '#c8e0ff'); }
  else if (p.op === 'discord') { const m = owEnt(p.t); if (m) floater(m.x, m.y, 'discord', '#d8a0ff'); }
  else if (p.op === 'provoke') { const m = owEnt(p.t); if (m) floater(m.x, m.y, 'provoked!', '#ff9a6a'); }
}
function owHide(op) { if (P.ghost) return log('Ghosts cannot do that.', '#ffb070'); owSend('hide', { op }); }
function owHideNews(p) {
  if (p.ph === 'begin') { P.task = { kind: 'owhide', online: true, label: 'Hiding', t0: GT, t1: GT + (p.dur || .7), still: true, x0: P.x, y0: P.y }; return; }
  const had = !!(P.task && P.task.kind === 'owhide'); if (had) P.task = null;
  if (p.ph === 'stop' && !had) return;   // the page already said why (moving ends it here too)
  if (p.ph === 'hidden') { P.hidden = true; P.stepBudget = 0; try { VFX.hide(P); } catch (e) { } }
  else if (p.ph === 'quiet') P.stepBudget = p.steps || 0;
  else if (p.ph === 'revealed') { P.hidden = false; P.stepBudget = 0; }
  if (p.msg) log(p.msg, p.ph === 'hidden' || p.ph === 'quiet' ? '#9fd0ff' : p.ph === 'revealed' ? '#ffb070' : p.ph === 'fail' ? '#a8a8a8' : undefined);
}
/* ---------- MP-05-08b: Snooping and Stealing (server/src/world/theft.ts). The server rolls, moves the item and tells you; the snooped
   pack is drawn by the game's own window (PANELS.snoop: SNOOP's pack2 is what the server showed). ---------- */
const OW_THIEF_ABIL = { snoop: 'snoop', steal: 'steal', pick: 'steal' }, OW_THIEF_SKILL = { snooping: 'snoop', stealing: 'steal' };
const owPackOwner = t => !!t && t !== P && !t.gone && ((t.kind === 'remote' && !t.ghost) || (t.kind === 'mon' && t.online && !t.ownedBy && !!HUMANOID[t.type] && alive(t)));
function owThief(op, item) {
  if (P.ghost) return log('Ghosts cannot do that.', '#ffb070');
  const t = P.sel; if (!owPackOwner(t)) return log(op === 'snoop' ? 'Select the person or creature whose pack you want to look into.' : 'Select the person or creature to steal from.', '#9fd0ff');
  owSend('thief', item ? { op, nid: t.nid, item } : { op, nid: t.nid });
}
function owStealIt(uid) { const e = SNOOP; if (!e || !e.pack2) return; const it = e.pack2.items.find(i => i.uid === uid); if (!it || !it.sid) return; P.sel = e; owThief('steal', it.sid); }
function owTheftNews(p, me) {
  if (p.ph === 'pack') { const e = ONW.remotes.get(p.nid); if (!e) return;
    const c = SF.newContainer('pack', 'ow' + p.nid); c.items = (p.items || []).map(owItem); e.pack2 = c; SNOOP = e;
    if (PANEL === 'snoop') renderPanel(); else openPanel('snoop'); return; }
  if (p.ph === 'begin') { P.task = { kind: 'owsteal', online: true, label: 'Stealing', t0: GT, t1: GT + (p.dur || 1), still: true, x0: P.x, y0: P.y }; return; }
  if (p.ph === 'stop' || p.ph === 'done') { if (P.task && P.task.kind === 'owsteal') P.task = null; if (p.ph === 'done' && p.ok) snd('loot.coin', { gain: .5 }); }
  if (p.msg) log(p.msg, p.ph === 'noticed' ? '#ff6a5a' : p.ph === 'done' && p.ok ? '#ffe08a' : '#ffb070');
}
/* ---------- MP-05-07: taming and pets (server/src/world/pets.ts). A pet is a server creature with an owner: yours is drawn and
   commanded as the game's own pet (kind 'pet': the blue ring, the Follow / Stay / Dismiss panel, "Pets attack" on a creature),
   someone else's as a creature with its owner's name. Taming, every order and every blow are the server's. */
function owPetEnter(p, now) {
  const W = ONW, mine = p.owner === W.charId, hue = SF_RAREHUES.clean(p.type, p.hue), n = SF_RAREHUES.name(hue, MON[p.type].n);   // owner 12-19: a rare coat
  const e = { kind: mine ? 'pet' : 'mon', online: true, id: 1e6 + p.nid, nid: p.nid, type: p.type, ...(hue ? { hue } : {}), ...(SF_RAREHUES.coatOk(p.coat) ? { coat: p.coat } : {}), name: mine ? 'your ' + n : (p.ownerName || 'someone') + "'s " + n, ownedBy: p.owner,
    order: p.order || 'follow', loyal: p.loyal, x: p.x, y: p.y, sect: p.sect, speed: p.speed, hp: p.hp, max: p.max, state: 'idle', buf: [[now, p.x, p.y, p.sect, p.speed]] };
  W.remotes.set(p.nid, e); ents.push(e); if (mine && W.tamedNid === p.nid) { W.tamedNid = 0; P.sel = e; } owBar();
}
function owTame() {
  if (P.ghost) return log('Ghosts cannot do that.', '#ffb070');
  const t = P.sel; if (!t || t.kind !== 'mon' || !alive(t)) return log('Select the creature you want to tame first.', '#9fd0ff');
  if (tameMin(t.type) === null) return log('That creature cannot be tamed.', '#ffb070');
  owSend('pet', { op: 'tame', nid: t.nid });
}
function owPetCmd(c, only) {   // only: one pet of yours (the Pets window's row), else the selected pet, else all of them
  const mine = ents.filter(e => e.kind === 'pet' && e.online && !e.gone && !e.foreign && !(c !== 'dismiss' && e.summon && e.summon.wild)); if (!mine.length) return;   // MP-05-06b: someone else's summon is drawn as a pet but is not yours; a wild one hears nobody
  const one = only && mine.includes(only) ? only : P.sel && P.sel.kind === 'pet' && !P.sel.foreign && mine.includes(P.sel) ? P.sel : null;
  if (c === 'dismiss') { const p = petRelease(mine, only); if (!p) return; return owSend('pet', { op: 'release', nid: p.nid }); }
  if (c === 'attack') {   // the PvP law, part 3c: a creature, another character or someone else's pet (the server judges the law)
    const t = P.sel, ok = t && t !== P && ((t.kind === 'mon' && t.online) || (t.kind === 'remote' && !t.ghost) || owTheirPet(t));
    if (!ok) return log('Select a creature or someone for your pets to attack.'); say(P, 'Attack!'); return owSend('pet', one ? { op: 'attack', nid: one.nid, at: t.nid } : { op: 'attack', at: t.nid }); }
  if (!SF_PETORDERS.ok(c)) return;   // controls C14: follow, stay, guard, halt (the server's petCommand rolls the control chance)
  say(P, SF_PETORDERS.SAY[c]); owSend('pet', one ? { op: c, nid: one.nid } : { op: c });
}
/* UOR-5b: a pack animal's pack online (server pets.ts / World.packOp). The window is the offline one (src/packbeasts.js packPanel),
   drawn from what the server last sent (ONW.beastPack); Load / Take name the item by its server id. */
const OW_PACK_ACTS = new Set(['beastopen', 'beasttake', 'beastput']);
function owPackAct(a, d) {
  if (P.ghost) return log('Ghosts cannot do that.', '#ffb070');
  if (a === 'beastopen') { const e = P.sel; if (!e || e.kind !== 'pet' || !e.online || e.foreign || !isPackBeast(e)) return log('Tap one of your pack animals first.', '#ffb070'); return owSend('pet', { op: 'pack', nid: e.nid }); }
  const B = ONW.beastPack, e = PACKUI; if (!B || !e || e.nid !== B.nid) { closePanel(); return; }
  /* QA v0.311 P1: a part (the window's number field) goes as qty; the server's World.packOp moves exactly that many or nothing */
  const it = a === 'beastput' ? P.pack.items.find(i => i.uid === +d.u) : B.items.find(i => i.uid === +d.u); if (!it || !it.sid) return;
  const q = partQty(a, it, d); if (q === null) return;
  owSend('pet', Object.assign({ op: a === 'beastput' ? 'load' : 'unload', nid: B.nid, item: it.sid }, q === undefined ? {} : { qty: q }));
}
function owPackNews(p, t) {
  if (!t) return; ONW.beastPack = { nid: p.t, items: (p.items || []).map(owItem), kg: +p.kg || 0, cap: +p.cap || 0 };
  t.cont = { kind: 'beast', items: ONW.beastPack.items };   // the offline window reads e.cont
  PACKUI = t; if (PANEL === 'beastpack') renderPanel(); else openPanel('beastpack');
}
function owPetNews(p, t) {
  const W = ONW, nm = t ? t.name : p.type && MON[p.type] ? 'your ' + MON[p.type].n : 'your pet';
  if (p.ph === 'slots') { W.petSlots = { used: +p.used || 0, off: (Array.isArray(p.off) ? p.off : []).filter(o => o && MON[o.type]) }; return; }   // src/petwin.js
  if (p.ph === 'taming') { const d = t && MON[t.type] ? MON[t.type].n : 'creature'; say(P, pick(['I always wanted a ' + d + ' like you.', 'Good ' + d + '.', 'Here ' + d + '.', 'I won\'t hurt you.'])); P.task = { kind: 'tame', online: true, label: 'Taming ' + d, t0: GT, t1: GT + (p.dur || 4), still: true, x0: P.x, y0: P.y }; return; }
  if (p.ph === 'stop') { P.task = null; if (p.msg) log(p.msg, '#ffb070'); return; }
  if (p.ph === 'failed') { P.task = null; log('You fail to tame the creature.'); if (p.angry) log('You seem to anger the beast!', '#ff8a6a'); return; }
  if (p.ph === 'tamed') { P.task = null; W.tamedNid = p.t; log('It seems to accept you as master.', '#7ee08a'); { const h = SF_RAREHUES.clean(p.type, p.hue); if (h) log(`Its ${SF_RAREHUES.gradeName(h)} ${SF_RAREHUES.HUES[h].n} coat is yours now; it keeps it for life.`, '#ffe08a'); } return; }
  if (p.ph === 'order') { if (t) t.order = p.order; return; }
  if (p.ph === 'now') { for (const r of Array.isArray(p.l) ? p.l : []) { const e = Array.isArray(r) && owEnt(r[0]); if (e && e.kind === 'pet') { if (Number.isFinite(r[1])) e.hp = r[1]; if (typeof r[2] === 'string') e.order = r[2]; } } return; }   // healed by itself, or back to following after a fight
  if (p.ph === 'unseen') { log(cap1(nm) + ' cannot see you.'); return; }
  if (p.ph === 'balked') { log(cap1(nm) + ' looks at you and winces.'); return; }
  if (p.ph === 'released') { if (P.sel === t) P.sel = null; const sl = p.summon && SUMMON_LOOK[String(p.type || '').replace('conj:', '')];
    log(cap1(t || !sl ? nm : 'your ' + sl.n) + (p.summon ? ' fades away.' : ' is released into the wild.')); return; }
  if (p.ph === 'died') { if (P.sel === t) P.sel = null; log(p.ghost && p.msg ? p.msg : cap1(nm) + ' has died.', p.ghost ? '#c8b0ff' : '#ff6a5a'); return; }
  /* SBX-14: bonding and a bonded pet's spirit (the offline lines: feedPet, killMon, TASKS.revive, freeSpirit) */
  if (p.ph === 'grew') { if (t) floater(t.x, t.y, 'learned', '#c8e0ff'); if (p.msg) log(p.msg, '#c8e0ff'); return; }   // SK.PET_GROW: a pet learned from a fight
  if (p.ph === 'bonded') { if (t) floater(t.x, t.y, 'bonded', '#ffe08a'); if (p.msg) log(p.msg, '#ffe08a'); return; }
  if (p.ph === 'reviving') { P.task = { kind: 'owrevive', online: true, label: 'Calling ' + nm + ' back', t0: GT, t1: GT + (p.dur || SF.SK.BOND.time), still: true, x0: P.x, y0: P.y }; return; }
  if (p.ph === 'revived') { if (P.task && P.task.kind === 'owrevive') P.task = null; if (p.msg) log(p.msg, p.ok ? '#ffe08a' : '#a8a8a8'); return; }
  if (p.ph === 'freed') { if (p.msg) log(p.msg, '#c8b0ff'); return; }
  if (p.ph === 'pack') { owPackNews(p, t); return; }   // UOR-5b
  /* MP-05-07b: feeding, loyalty, Veterinary, Animal Lore, Herding (the offline lines: feedPet, petLoyaltyTick, TASKS.vet, loreUse, herdUse) */
  if (p.loyal !== undefined && t) t.loyal = p.loyal;
  if (p.ph === 'fed') { if (t) floater(t.x, t.y, 'munch', '#7ee08a'); log(`${cap1(nm)} eats the ${(SF.ITEMS[p.food] ? SF.ITEMS[p.food].n : 'food').toLowerCase()} and looks ${loyaltyWord({ loyal: p.loyal })}.`, '#7ee08a'); return; }
  if (p.ph === 'mood') { if (p.hungry) log(`${cap1(nm)} looks hungry. (Feed pet)`, '#ffb070'); return; }
  if (p.ph === 'wild') { if (P.sel === t) P.sel = null; log(`${cap1(nm)} seems to have decided that it is better off without a master!`, '#ff8a6a'); return; }
  if (p.ph === 'treating') { P.task = { kind: 'vet', online: true, label: (p.cure ? 'Curing ' : 'Treating ') + nm, t0: GT, t1: GT + (p.dur || 3) }; return; }
  if (p.ph === 'treated') { P.task = null; if (p.cured && t) floater(t.x, t.y, 'cured', '#7ee08a'); if (p.msg) log(p.msg, p.amt || p.cured ? '#7ee08a' : undefined); return; }
  if (p.ph === 'lore') { if (!p.ok) return log('You can\'t think of anything you know offhand.', '#a8a8a8');
    const r = v => p.exact ? v : v + '±5', diet = { meat: 'eats meat', fish: 'eats fish', veg: 'grazes on plants', any: 'eats anything' }[p.diet] || 'cannot be fed';
    log(`${cap1(p.name || nm)}: health ${p.hp}/${p.max}, STR ${r(p.str)}, DEX ${r(p.dex)}, armor ${p.armor}; ${diet}; ${p.min === null || p.min === undefined ? 'cannot be tamed' : 'tamable from ' + Number(p.min).toFixed(1)}${p.loyal !== undefined ? '; seems ' + loyaltyWord({ loyal: p.loyal }) : ''}${typeof p.grow === 'string' ? '; ' + p.grow : ''}.`, '#e8d8b0');
    if (typeof p.grade === 'string' && p.base) log(`Its build: ${p.grade}; it starts with health ${p.base.hp}, fighting ${p.base.atk}, defence ${p.base.def}, blows ${(p.base.dmg || []).join('-')}.${p.softer ? ' ' + SF.SK.SOFTER : ''}`, '#e8d8b0');   // owner 12-19: its quality grade (SK.PET_QUALITY)
    { const hl = t && SF_RAREHUES.lore(SF_RAREHUES.clean(t.type, t.hue)); if (hl) log(hl, '#ffe08a'); } return; }
  if (p.ph === 'herd') { if (!p.ok) return log('You don\'t seem to be able to persuade that to move.', '#a8a8a8'); if (t) floater(t.x, t.y, 'herded', '#c8e0ff'); log(`The ${MON[p.type] ? MON[p.type].n : 'animal'} is herded toward the spot.`, '#c8e0ff'); }
}
/* MP-05-07b: Treat, Feed, Animal Lore and Herding on the selected creature (the offline abilities pick by tap; online the selection
   is the target, as for Tame). Treat and Feed take your selected pet, else your only one. */
const OW_PET_CARE = new Set(['vet', 'feed', 'lore', 'herd', 'callpet', 'freepet']);   // SBX-14: callpet / freepet, a bonded pet's spirit
function owPetCare(id) {
  if (P.ghost) return log('Ghosts cannot do that.', '#ffb070');
  const t = P.sel;
  if (id === 'callpet' || id === 'freepet') return owSend('pet', { op: id === 'callpet' ? 'revive' : 'free' });
  if (id === 'vet' || id === 'feed') {
    const mine = ents.filter(e => e.kind === 'pet' && e.online && !e.gone && e.hp > 0 && !e.foreign), p = t && t.kind === 'pet' && !t.foreign ? t : mine.length === 1 ? mine[0] : null;   // MP-05-06b: never someone else's summon
    if (!p) return log(id === 'vet' ? 'Select the pet to treat.' : 'Select the pet to feed.', '#9fd0ff');
    if (id === 'vet' && !SF.count(P.pack, 'bandage')) return log('You need a bandage.', '#ffb070');
    return owSend('pet', { op: id, nid: p.nid });
  }
  if (!t || (t.kind !== 'mon' && t.kind !== 'pet') || !t.online || !alive(t)) return log(id === 'lore' ? 'Select a creature to study.' : 'Select the animal to herd.', '#9fd0ff');
  if (id === 'lore') return owSend('pet', { op: 'lore', nid: t.nid });
  if (!SF.count(P.pack, 'crook') && !(P.equip.weapon && P.equip.weapon.id === 'crook')) return log('You need a shepherd\'s crook (Carpentry makes them).', '#ffb070');
  if (t.kind !== 'mon' || t.ownedBy) return log('You can only herd animals.', '#ffb070');   // which kinds are animals: the server's species
  const nid = t.nid;
  AIM = { kind: 'herd', range: SF.SK.HERD.dest, r: .6, ok: true, pt: null, herd: true, fn: pt => { AIM = null; owSend('pet', { op: 'herd', nid, x: Math.round(pt.x * 100) / 100, y: Math.round(pt.y * 100) / 100 }); } };
  log('Tap where the animal should go.', '#9fd0ff');
}
/* ---------- MP-05-08d: the knowledge skills and Begging (server/src/world/lore.ts, docs/server/LORE.md). The selection is the
   target (as for Animal Lore online); Anatomy with nothing chosen reads yourself. The server checks reach, sight and the
   skill, and says the game's own line. */
const OW_LORE_ABIL = new Set(['anatomy', 'evalint', 'armslore', 'itemid', 'taste', 'beg', 'forensic', 'spirit']);
function owLore(id) {
  if (P.ghost) return log('Ghosts cannot do that.', '#ffb070');
  const t = P.sel;
  if (id === 'anatomy') { if (t && t !== P && !((t.kind === 'mon' || t.kind === 'pet' || t.kind === 'remote') && t.online !== false && t.nid)) return log('Select a living creature or person for Anatomy.', '#ffb070'); return owSend('lore', { op: 'anatomy', nid: t && t !== P ? t.nid : ONW.nid }); }
  if (id === 'evalint') { if (t && t !== P && !(t.nid && (t.kind === 'mon' || t.kind === 'pet' || t.kind === 'remote' || (t.kind === 'npc' && t.folk)))) return log('Tap a creature or person to judge.', '#9fd0ff'); return owSend('lore', { op: 'evalint', nid: t && t !== P ? t.nid : ONW.nid }); }
  if (id === 'beg') { if (!t || t.kind !== 'npc' || !t.folk || t.role === 'guard') return log('Select the person to beg from.', '#9fd0ff'); return owSend('lore', { op: 'beg', nid: t.nid }); }
  if (id === 'forensic') return owSend('lore', t && t.kind === 'corpse' && t.online && !t.chestKey ? { op: 'forensic', nid: t.nid } : { op: 'forensic' });
  if (id === 'spirit') return owSend('lore', { op: 'spirit' });
  if (id === 'armslore') { const w = P.equip.weapon || P.equip.chest; if (w && w.sid) return owItemCmd('armslore', { item: w.sid }); }
  log(id === 'armslore' ? 'Choose a weapon or piece of armor in your backpack (Arms Lore).' : id === 'taste' ? 'Choose food, drink or a potion in your backpack and press Taste.' : 'Choose an item in your backpack and press Identify.'); try { openPanel('bag'); } catch (e) { }
}
function owLoreItem(op, u) { if (P.ghost) return log('Ghosts cannot handle items.', '#ffb070'); const sid = owSidOf(u); if (!sid) return log('That item is gone.', '#ffb070'); try { closePanel(); } catch (e) { } owItemCmd(op, { item: sid }); }
function owLoreNews(p) {
  if (p.op === 'appraise' && p.ph === 'begin') { P.task = { kind: 'owappraise', online: true, label: 'Appraising', t0: GT, t1: GT + (p.dur || SF.APPRAISE_TIME), still: true, x0: P.x, y0: P.y }; return; }
  if (p.op === 'appraise' && P.task && P.task.kind === 'owappraise') P.task = null;
  if (p.op === 'beg') { const f = p.t ? ONW.remotes.get(p.t) : null; if (p.ask) say(P, p.ask); if (f && p.reply) say(f, p.reply); }
  if (p.op === 'spirit' && p.ok) P.spiritUntil = GT + (p.dur || 60);
  if (p.op === 'taste' && p.ok) { const it = P.pack.items.find(i => i && i.sid === p.item); if (it) { it.tasted = true; if (p.poison && SF.ITEMS[it.id] && SF.ITEMS[it.id].use === 'eat') it.poison = p.poison; P.pack.ver = (P.pack.ver || 0) + 1; } }   // the server hides food poison until it is tasted (server items.ts shownProps)
  if (p.msg) log(p.msg, !p.ok ? '#a8a8a8' : p.op === 'beg' ? '#ffe08a' : p.op === 'spirit' ? '#c8b0ff' : p.op === 'taste' && p.poison ? '#7be07b' : '#e8d8b0');
}
/* MP-05-09f: treasure maps. Decode asks the server (Cartography is checked there); a decoded map only shows where it points.
   Dig: the server finds the decoded map whose spot is in reach and digs for 3 s standing still. */
function owDecode(u) {
  if (P.ghost) return log('Ghosts cannot handle items.', '#ffb070');
  const it = P.pack.items.find(i => i.uid === +u && i.id === 'tmap'); if (!it || !it.sid) return log('That map is gone.', '#ffb070');
  if (it.decoded) return log(`The map shows a spot near ${it.tx}, ${it.ty}. It is pinned on your map.`);
  owItemCmd('decode', { item: it.sid });
}
function owDig() {
  if (P.ghost) return log('Ghosts cannot do that.', '#ffb070');
  const it = P.pack.items.find(i => i.id === 'tmap' && i.decoded && !i.dug && Number.isFinite(i.tx) && Math.hypot(i.tx + .5 - P.x, i.ty + .5 - P.y) <= 3);
  owItemCmd('dig', it && it.sid ? { item: it.sid } : {});
}
/* MP-05-06b, the summons (server/src/world/conjure.ts): a summon is a server creature with an owner and its spell (summon: id). Each is
   drawn as the game's own (src/magic.js drawSummon, or Call Creature's boar or hound): kind 'pet' for everyone, so the game's
   pet art and panel apply; one that is someone else's is marked foreign and never takes your orders. A wild one hears nobody. */
function owSummonEnter(p, now) {
  const W = ONW, sp = SF.SPELL[p.summon], look = SUMMON_LOOK[p.summon], type = MON[p.type] ? p.type : null, mine = p.owner === W.charId;
  const n = type ? 'conjured ' + MON[type].n : look ? look.n : 'summoned creature', s = sp && sp.summon;
  const e = { kind: 'pet', online: true, id: 1e6 + p.nid, nid: p.nid, type, name: mine ? 'your ' + n : (p.ownerName || 'someone') + "'s " + n, ownedBy: p.owner, foreign: !mine,
    order: p.order || 'follow', slots: s ? s.slots : 1, until: GT + (+p.ttl || 0),
    summon: { id: p.summon, wild: !!p.wild, col: look && look.col, banish: s && s.banishDifficulty, circle: sp && sp.circle },
    x: p.x, y: p.y, sect: p.sect, speed: p.speed, hp: p.hp, max: p.max, state: 'idle', buf: [[now, p.x, p.y, p.sect, p.speed]] };
  W.remotes.set(p.nid, e); ents.push(e); owBar();
}
function owConjured(p, a) {   // summonAt's ring and line, for the caster
  const look = SUMMON_LOOK[p.id], sp = SF.SPELL[p.id]; if (Number.isFinite(p.x)) VFX.arrive(p.x, p.y); FX.push({ k: 'ring', x: p.x, y: p.y, c: (look && look.col) || '#e0e0ff', t0: GT, dur: .9 });
  try { if (sp) spellSnd(sp, { x: p.x, y: p.y }); } catch (e) { }
  if (a !== P || !sp) return; const t = owEnt(p.t), n = t ? t.name.replace(/^your /, '') : look ? look.n : 'a creature';
  log(p.wild ? `${cap1(n)} answer${p.id === 'magery.33' ? '' : 's'}. They choose their own victims — keep clear.` : `${cap1(n)} answers. Select a creature and order your pets to attack.`, '#ffe08a');
}
function owSummonGone(p, t) {   // banish / summonTick's fade
  FX.push({ k: 'ring', x: t.x, y: t.y, c: '#e0e0ff', t0: GT, dur: .7 });
  if (t.ownedBy === ONW.charId) log(p.why === 'faded' ? cap1(t.name) + ' fades away.' : cap1(t.name) + ' is banished.', p.why === 'faded' ? undefined : '#e0e0ff');
  else floater(t.x, t.y, 'banished', '#e0e0ff');
  if (P.sel === t) P.sel = null;
}
function owBanishSeen(p, a, t, sp) {
  try { if (sp) spellSnd(sp, t || { x: p.x, y: p.y }); } catch (e) { }
  if (Number.isFinite(p.r)) FX.push({ k: 'ring', x: p.x, y: p.y, c: '#e0e0ff', t0: GT, dur: .9 });
  for (const nid of p.held || []) { const v = owEnt(nid); if (v) { floater(v.x, v.y, 'holds on', '#c8c8c8'); if (a === P) log(`${cap1(v.name)} resists banishment.`); } }
  if (a === P && Number.isFinite(p.r) && !(p.banished || []).length && !(p.held || []).length) log('No summon of yours stands there.', '#c8c8c8');
}
/* snare kits (server/src/world/snares.ts): your own and your party's snares, and the ones you have found, drawn by the game's own TRAPS */
function owSnares(list) {
  for (let i = TRAPS.length - 1; i >= 0; i--) if (TRAPS[i].nid || TRAPS[i].owner === 'P') TRAPS.splice(i, 1);
  for (const s of (Array.isArray(list) ? list : []).slice(0, 200)) if (s && Number.isSafeInteger(s.id) && Number.isFinite(s.x) && Number.isFinite(s.y)) TRAPS.push({ nid: s.id, x: s.x, y: s.y, owner: s.mine ? 'P' : 'online', hidden: false });
}
/* somebody else's snare that you have found, within reach */
function owSnareNear() { let best = null, bd = 2; for (const t of TRAPS) { if (!t.nid || t.owner === 'P') continue; const d = Math.hypot(t.x - P.x, t.y - P.y); if (d <= bd) { bd = d; best = t; } } return best; }
function owSnareSprung(p, t, me) {
  try { sndAt('trap.spring', p); } catch (e) { }
  if (t) { floater(t.x, t.y, 'snared', '#e8d090'); if (p.slow > 0) t.slowUntil = GT + p.slow; if (t.kind !== 'mon' && p.dmg) floater(t.x, t.y - .4, '-' + p.dmg, '#ff8a6a'); }
  if (me) log('A snare bites your leg! Slowed.', '#ff8a6a');
}
function owChestMsg(p) {
  if (p.k === 'snares') return owSnares(p.list);
  if (p.k === 'snared' || p.k === 'unsnared') { if (P.task && P.task.kind === 'owpick') P.task = null; if (p.k === 'snared') try { snd('trap.set', { key: 'P' }); } catch (e) { }
    log(p.k === 'snared' ? 'Snare set. It arms in a second and lasts 3 minutes.' : 'You disarm the snare and salvage a shard.'); return; }
  if (p.k === 'pick') { P.task = { kind: 'owpick', online: true, label: p.job === 'search' ? 'Searching' : p.job === 'disarm' || p.job === 'unsnare' ? 'Disarming' : p.job === 'snare' ? 'Setting snare' : p.job === 'dig' ? 'Digging' : 'Picking lock', t0: GT, t1: GT + (p.dur || SF.LOCK_TIME), still: true, x0: P.x, y0: P.y }; if (!p.job) try { sndAt('lock.pick', { x: p.x + .5, y: p.y + .5 }); } catch (e) { } return; }
  if (p.k === 'found') {   // MP-05-09c (game.js TASKS.search)
    if (P.task && P.task.kind === 'owpick') P.task = null; const list = Array.isArray(p.list) ? p.list : [];
    for (const f of list) { const c = Array.isArray(f) && CHESTS.get(f[1] * W + f[0]); if (!c) continue; c.trapSeen = true; if (!c.mimic) c.trap = f[2]; floater(c.x + .5, c.y + .5, 'trapped!', '#ffe08a'); }
    const n = list.length + (p.people || 0) + (p.mons || 0) + (p.snares || 0); log(n ? `You uncover ${n} hidden thing${n > 1 ? 's' : ''}.` : p.ok ? 'You can see nothing hidden there.' : 'You fail to see anything hidden.', n ? '#ffe08a' : undefined);
    FX.push({ k: 'ring', x: P.x, y: P.y, c: '#ffe08a', t0: GT, dur: .8, r: +p.r || 4 }); return; }
  if (p.k === 'disarmed') { if (P.task && P.task.kind === 'owpick') P.task = null; const c = CHESTS.get(p.y * W + p.x); if (c) { c.trap = 0; c.trapSeen = false; } log('You successfully render the trap harmless.', '#7ee08a'); return; }
  /* MP-05-09f: a treasure map decoded (game.js ITEM_SKILL.decode pins it) and dug up (game.js treasureUp) */
  if (p.k === 'decoded') { if (!p.fail) { P.cx.pins = P.cx.pins || []; const u = (P.pack.items.find(i => i.sid === p.item) || {}).uid, pk = 'tmap:' + (u || p.item); if (!P.cx.pins.some(q => q.k === pk)) P.cx.pins.push({ k: pk, n: `Treasure (level ${p.lvl})`, x: p.x, y: p.y }); } log(p.msg, p.fail ? '#a8a8a8' : '#ffe08a'); return; }
  if (p.k === 'dug') { if (P.task && P.task.kind === 'owpick') P.task = null; log('You dig up a treasure chest! Its guardians rise to defend it.', '#ffe08a'); return; }
  if (p.k === 'breathes') { floater(p.x + .5, p.y + .5, 'it breathes', '#ffe08a'); log('Something under that lid breathes. This chest is a mimic. (Interact again to wake it.)', '#ffb070'); return; }
  if (p.k === 'picked') { if (P.task && P.task.kind === 'owpick') P.task = null; log('The lock quickly yields to your skill.', '#ffe08a'); try { sndAt('door.unlock', { x: p.x + .5, y: p.y + .5 }); } catch (e) { } return; }
  if (p.k === 'stop') { if (P.task && P.task.kind === 'owpick') P.task = null; if (p.reason) log(p.reason, '#ffb070'); }
}
/* the loot of an open chest: kept as a pseudo-remains (never drawn: the chest tile is) so the loot window and take work as for remains */
function owChestEnter(p) {
  const O = ONW, x = Math.floor(p.x), y = Math.floor(p.y), k = y * W + x, c = CHESTS.get(k), cont = SF.newContainer('chest'); cont.items = [];
  const e = { kind: 'corpse', online: true, chestKey: k, full: !!p.full, opened: false, nid: p.nid, id: 2e6 + p.nid, x: p.x, y: p.y, sect: 0, name: 'chest', pile: false, mine: false, owner: null, cont, expires: GT + (p.left || 600), t0: GT - 1, skinned: true, speed: 0, gone: false };
  O.remotes.set(p.nid, e); if (c) { c.open = true; c.owCont = e; c.unsealed = 0; }
  if (O.chestOpen && O.chestOpen.nid === p.nid) { const q = O.chestOpen; O.chestOpen = null; owRemainsItems(q); try { sndAt('chest.open', e, { delay: .1 }); } catch (x2) { } }
}
/* MP-05-06b, the chest spells (server/src/world/containers.ts): Rune Trap, Unravel Trap, Arcane Lock, Open Seal and Far Hand aim
   at a chest like a ground spell (AIM, with the range ring) and send the point; the server finds the chest, and everyone in view
   sees what happened (spell { chest: [x, y], res }) with the game's own rings and lines (src/magic.js chestSpell). */
/* MP-05-06b: Unveil aims at a point on the ground like Blink Step (the second tap on the spell centres it on you) */
function owUnveilPhase(p, sp) {
  if (!sp || sp.effect !== 'detection') return false;
  if (p.ph !== 'prep' && p.ph !== 'held') { if (AIM && AIM.kind === 'blink') AIM = null; return false; }
  if (p.ph !== 'held') return false;
  P.prep = null; P.held = { sp, t0: GT, until: GT + (p.hold || SF.MAGERY.HOLD), online: true }; try { snd('magic.prepare', { key: 'P' }); } catch (e) { }
  AIM = { kind: 'blink', r: sp.radius || 3, range: sp.range || SF.SPELL_RANGE, fn: pt => { if (!P.held || P.held.sp !== sp) { AIM = null; return; } owSend('cast', { op: 'release', x: Math.round(pt.x * 100) / 100, y: Math.round(pt.y * 100) / 100 }); } };
  log(`${sp.n} is held for ${p.hold || SF.MAGERY.HOLD} s. Tap the ground within ${AIM.range} m to sweep ${AIM.r} m around it; ${mgLetGo()}.`, '#ffe08a'); return true;
}
const OW_CHEST_TGT = new Set(['container', 'object']);
function owChestPhase(p, sp) {
  if (!sp || !OW_CHEST_TGT.has(sp.tgt)) return false;
  if (p.ph !== 'prep' && p.ph !== 'held') { if (AIM && AIM.kind === 'blink') AIM = null; return false; }
  if (p.ph !== 'held') return false;
  P.prep = null; P.held = { sp, t0: GT, until: GT + (p.hold || SF.MAGERY.HOLD), online: true }; try { snd('magic.prepare', { key: 'P' }); } catch (e) { }
  AIM = { kind: 'blink', r: .6, range: sp.range || SF.SPELL_RANGE, fn: pt => { if (!P.held || P.held.sp !== sp) { AIM = null; return; } owSend('cast', { op: 'release', x: Math.round(pt.x * 100) / 100, y: Math.round(pt.y * 100) / 100 }); } };
  log(`${sp.n} is held for ${p.hold || SF.MAGERY.HOLD} s. Tap a chest within ${AIM.range} m; ${mgLetGo()}.`, '#ffe08a'); return true;
}
const OW_CHEST_RES = { set: ['A spark settles into the latch.', '#ffb070', '#ff8a40'], already: ['That latch already carries a rune trap.'], pulled: ['You pull the spark from the latch.', '#7ee08a', '#c8c8c8'],
  none: ['There is no rune trap on that latch.'], unsealed: ['The lock gives way. Any trap on it is still armed.', '#ffe08a'], undone: ['That lock is already undone.'], open: ['That chest is already open.'],
  touch: ['The far hand touches the latch. Nothing happens.', undefined, '#c8e0ff'] };
function owChestSpellSeen(p, a, sp) {
  const c = CHESTS.get(p.chest[1] * W + p.chest[0]), at = { x: p.chest[0] + .5, y: p.chest[1] + .5 }, o = OW_CHEST_RES[p.res];
  if (p.res === 'unsealed' && c) c.unsealed = GT + 600;   // the next Interact lifts the lid (owDevice): no lockpick
  if (o && o[2]) FX.push({ k: 'ring', x: at.x, y: at.y, c: o[2], t0: GT, dur: .6 });
  try { if (sp) spellSnd(sp, at); } catch (e) { } if (a !== P) return;
  if (p.res === 'strong') return log(`The seal is too strong (Magery ${p.need}).`, '#ffb070');
  if (p.res === 'touch' && p.sprung) return;   // the burst says the rest (owRuneBurst)
  if (o) log(o[0], o[1]);
}
function owRuneBurst(p, t, me) {   // src/magic.js springRuneTrap
  const at = { x: p.x + .5, y: p.y + .5 }; FX.push({ k: 'boom', x: at.x, y: at.y, r: .8, t0: GT, dur: .5 }); try { sndAt('combat.blast', at); } catch (e) { }
  if (t && p.dmg) floater(t.x, t.y, '-' + p.dmg, '#ff8a6a');
  if (me) log(`A rune trap bursts in your face: ${p.dmg || 0}${p.resisted ? ' (resisted)' : ''}.`, '#ff8a6a', 'combat');
  else if (!t && Math.hypot(at.x - P.x, at.y - P.y) < 12) log('The rune trap bursts at the latch, harming no one.', '#ffb070');
}
function owChestShut(e) { const c = CHESTS.get(e.chestKey); if (c && c.owCont === e) { c.open = false; c.owCont = null; c.trap = 0; c.trapSeen = false; } }   // relocked: a new trap nobody has found
/* what the server says a device changed in the realm's ground (welcome, resync, tiles): the prediction's world and the game's own map */
const OW_HIDDEN = new Map();   // chests a device took away, by tile: kept here, not on ONW, because the welcome's tiles are read before ONW exists
const OW_GROUND = new Map();   // each tile a device has changed on this page → the world's own tile
/* the whole list at a reconnect: what is no longer on it went back while the line was down (a fire burnt out, a chest crumbled, or the
   server restarted and its false walls stand again), as fields, gates and doors are read anew */
function owTilesAll(world, list) {
  if (!Array.isArray(list)) return; const on = new Set(list.map(r => Array.isArray(r) ? r[1] * W + r[0] : -1));
  owTiles(world, [...OW_GROUND].filter(([k]) => !on.has(k)).map(([k, t]) => [k % W, Math.floor(k / W), t]).concat(list));
}
function owTiles(world, set) {
  if (!Array.isArray(set)) return;
  for (const r of set) {
    if (!Array.isArray(r) || r.length < 3) continue; const [x, y, t] = r; if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(t)) continue;
    SF_COLLISION.setTile(world, x, y, t); const k = y * W + x, was = tAt(x, y); if (was === t) continue;
    if (!OW_GROUND.has(k)) OW_GROUND.set(k, was); const own = OW_GROUND.get(k) === t; if (own) OW_GROUND.delete(k);
    tSet(x, y, t); if (t !== T.WL) VOID[k] = 0;
    if (t === T.FP && !STATIONS.some(s => s.x === x && s.y === y)) STATIONS.push({ k: 'fire', x, y, camp: true });   // MP-05-05b: a campfire is a cooking fire while it burns
    if (was === T.FP && t !== T.FP) { const i = STATIONS.findIndex(s => s.camp && s.x === x && s.y === y); if (i >= 0) STATIONS.splice(i, 1); }
    if (was === T.CH && t !== T.CH) { const c = CHESTS.get(k); if (c && c.treasure) CHESTS.delete(k); else if (c) { OW_HIDDEN.set(k, c); CHESTS.delete(k); } }   // a mimic woke: its chest is gone; a dug treasure chest is gone for good (MP-05-09f)
    if (t === T.CH && OW_HIDDEN.has(k)) { CHESTS.set(k, Object.assign(OW_HIDDEN.get(k), { open: false, owCont: null })); OW_HIDDEN.delete(k); }   // and back
    else if (t === T.CH && !CHESTS.has(k)) CHESTS.set(k, { x, y, tier: 1, open: false, refill: 0, treasure: 1, under: was, trap: 0, trapSeen: false });   // MP-05-09f: a dug treasure chest (the server keeps its level and trap)
    if (typeof LK !== 'undefined') for (const z of Object.keys(LK.falseWalls)) if (LK.falseWalls[z].some(([fx, fy]) => fx === x && fy === y) && !LK.open[z] !== own) { LK.open[z] = own ? 0 : 1; for (const l of LK.levers) if (l.zone === z) lkLeverArt(l.p, LK.open[z]); }
  }
}
/* ---------- online counters (Server Economy v1): the server keeps the bank and the shops; the panels are the game's own ---------- */
function owOpenCounter(e) {
  if (e.counter === 'boat') return owSail(e);   // UOR-1e: a captain or ferry crew carries you; there is no counter
  if (e && e.counter === 'vendor' && typeof vnOpen === 'function') return vnOpen(e);   // UOR-4a: a player vendor has its own window
  if (!ONW || !ONW.economy) return log('Banks and shops are not online on this server.', '#ffb070');
  if (P.ghost) return log('The keeper cannot see you.', '#ffb070');
  if (dist(e, P) > OW_COUNTER_REACH) return log(`Walk up to ${e.name.split(',')[0]} to ${e.counter === 'bank' ? 'bank' : e.counter === 'trainer' ? 'learn' : e.counter === 'quest' ? 'ask about work' : e.counter === 'talk' ? 'talk' : 'trade'}.`);
  KITUI.quiet = 0; SERVED = e; P.talkTo = e; PTAB = 'buy'; owSend('counter', { op: 'open', at: e.nid });
}
/* UOR-1e (docs/server/VOYAGES.md): boats, ferries and the public moongates are the server's. A tap on a captain within reach sails
   (anniabreen.js annTalk: the dead are turned away with the captain's own line); the moongate picker's Travel (annGateTo) sends
   voyage { to }. The server moves you; the next state puts you there, and combat { k: 'voyage' } tells you where. */
function owSail(e) {
  if (!ONW || !ONW.voyages) return log('Boats are not online on this server.', '#ffb070');
  if (P.ghost) { say(e, 'I cannot carry the dead. Find a healer first.'); return; }
  if (dist(e, P) > OW_COUNTER_REACH) return log(`Walk up to ${String(e.name).split(',')[0]} to sail.`);
  owSend('voyage', { at: e.nid });
}
function owMoongate(g) {
  if (!ONW || !ONW.voyages) return log('The moongates are not online on this server.', '#ffb070');
  P.mgDeb = { out: false }; owSend('voyage', { to: g.id });   // step out before the gate asks again, as offline
}
function owVoyaged(p) {
  const gate = p.kind === 'gate'; P.task = null; P.batch = null; P.sel = null; if (PANEL === 'mgpick') { MGPICK = null; closePanel(); }
  if (gate) P.mgDeb = { out: false };
  log(String(p.msg || ''), gate ? '#9fc4ff' : '#ffe08a');
  try { snd(gate ? 'magic.blink' : 'world.surf'); } catch (x) { }
}
/* what the server shows at the counter: the bank's contents (into P.bank, which the game's bank panel draws), or a shop's prices */
function owCounter(p) {
  const W = ONW, e = W.remotes.get(p.nid); if (!e || e.kind !== 'npc') return;
  if (W.left === p.nid) { W.left = null; if (p.quests) owQuestState(p.quests); return; }   // the giver's view that follows an Accept: the window was closed because the work is elsewhere, and this opened it again over the arrow
  const tax = Number.isSafeInteger(p.tax) && p.tax >= -100 && p.tax <= 100 ? p.tax : 0, taxed = v => v + (tax > 0 ? Math.floor(v * tax / 100) : -Math.floor(v * -tax / 100));   // BW-07: a held town's tax on what the shop sells
  W.counter = { nid: p.nid, kind: p.kind, ship: p.kind === 'ship' ? p : null, stock: p.stock ? (tax ? p.stock.map(r => Object.assign({}, r, { price: taxed(r.price | 0) })) : p.stock) : null, offers: p.offers || null, lessons: p.lessons || null, orders: p.orders || null, gold: p.gold, purse: Number.isFinite(p.purse) ? p.purse : undefined, stable: p.stable || null, herald: p.herald || null, tax };   // stable: UOR-5a, a stablemaster's (src/stables.js stableBlock draws it)   // D-03: what the keeper can pay
  if (p.herald && typeof p.say === 'string' && /^"Paid,/.test(p.say)) W.hdDraft = null;   // SBX-7: the advert is hired: the box is empty again
  if (tax && !(W.taxSeen === p.nid)) { W.taxSeen = p.nid; log(`This town is held in the banner war: its tax on what shops sell is ${tax > 0 ? '+' : ''}${tax} % (shown in the prices).`, '#e0c070'); }
  if (typeof p.say === 'string' && p.say) { say(e, p.say); log(p.say, p.stable ? '#e8d8b0' : '#ffb070'); }   // UOR-5a: a stablemaster's line is news, not a refusal   // D-03: a sale cut short by the purse
  if (p.kind === 'bank') { P.bank.items = (p.bank || []).map(owItem); P.bank.ver = (P.bank.ver || 0) + 1; }
  if (p.kind === 'bank' && kitQuiet()) { if (PANEL === 'kit') renderPanel(); return; }   // restocked with a key: the bank window stays as it was
  if (p.kind === 'talk') { W.counter = null; if (e.role === 'king') abAudience(e, p.aud | 0); else abTalk(e); return; }   // PL-09-01: only words, the game's own; the server says which audience this is (0: the court has risen)
  if (p.quests) owQuestState(p.quests);   // MP-05-10: a giver's counter carries the character's quests
  P.talkTo = e; const want = p.kind === 'ship' ? 'shipwright' : p.kind === 'bank' ? 'bank' : p.kind === 'trainer' ? 'trainer' : p.kind === 'quest' ? (e.role === 'quaywarden' ? 'quest' : 'guild') : 'shop';   // MP-05-10c: Brann's own panel (game.js questPanel)   // a teacher's lessons: the game's trainer panel (Server Trainers v1); MP-05-10b: Dena's and Mara's work, the game's guild panel
  if (PANEL !== want) { openPanel(want); try { snd('ui.open'); } catch (x) { } } else renderPanel();
}
/* D-03: online, the shop panel shows the server's numbers (its prices, what it pays for each backpack item, the keeper's purse),
   not the offline market's (game.js PANELS.shop) */
function owShopNums(n) { const c = ONW && ONW.counter; return c && c.kind === 'shop' && n && n.nid === c.nid ? c : null; }
/* the bank and shop buttons: the dataset names an item by its client uid (or a slot, or what to buy); the server checks the rest */
function owCounterAct(a, d) {
  const W = ONW, c = W.counter, e = P.talkTo; if (!c || !e || e.nid !== c.nid) { log('You are no longer at the counter.', '#ffb070'); closePanel(); return; }
  const at = c.nid, send = p => owSend('counter', Object.assign({ at }, p));
  if (a === 'depgold') { send({ op: 'depositgold' }); try { snd('loot.coin'); } catch (x) { } return; }
  if (a === 'depeq') { send({ op: 'depositworn', slot: d.s }); return; }
  if (a === 'notewrite') { const el = document.getElementById('notegold'), n = el ? Math.floor(+el.value) : 0; if (!(n >= SF.NOTE.MIN && n <= SF.NOTE.MAX)) return log(`A note is written for ${SF.goldText(SF.NOTE.MIN)} to ${SF.goldText(SF.NOTE.MAX)} gold.`, '#ffb070'); NOTE_UI.v = n; send({ op: 'note', qty: n }); try { snd('ui.page'); } catch (x) { } return; }   // UOR-1a: the server writes it from the bank
  if (a === 'stablein') { const nid = +d.p; if (Number.isSafeInteger(nid) && nid > 0) send({ op: 'stable', pet: nid }); return; }   // UOR-5a: the server checks the pet, the slots and the fee
  if (a === 'stableout') { if (typeof d.id === 'string' && d.id) send({ op: 'claim', row: d.id }); return; }
  if (a === 'stabledeed') { if (typeof d.id === 'string' && d.id) send({ op: 'petdeed', row: d.id }); return; }   // owner 12-19: pet deeds
  if (a === 'stabledeedout') { const sid = owSidOf(d.u); if (sid) send({ op: 'petclaim', item: sid }); return; }
  if (a === 'packbuy') { if (SF.SK.beastForSale(d.t)) send({ op: 'beast', itemDef: d.t }); return; }   // UOR-5c: the riding horse too   // UOR-5b: the server checks the gold and the follower place
  if (a === 'wotake') { send({ op: 'order', act: 'take' }); return; }   // SBX-3: the server works out the hour's offer and checks the hour
  if (a === 'wofill') { const sid = owSidOf(d.u); if (sid) send({ op: 'order', act: 'fill', item: sid }); return; }   // SBX-3: the server takes what fits, pays from the purse
  if (a === 'nrepair') { const sid = owSidOf(d.u); if (sid) { send({ op: 'repair', item: sid }); try { snd('craft.smith'); } catch (x) { } } return; }   // gold sinks: the server checks the keeper, the piece and the price
  if (a === 'notecash') { const sid = owSidOf(d.u); if (sid) { send({ op: 'cash', item: sid }); try { snd('loot.coin'); } catch (x) { } } return; }
  if (a === 'dep' || a === 'wd' || a === 'sell') {
    const sid = owSidOf(d.u); if (!sid) return;
    if (a === 'sell') { const it = P.pack.items.find(i => i.sid === sid); if (!it) return; send({ op: 'sell', item: sid, qty: d.all ? it.qty : 1 }); try { snd('loot.coin'); } catch (x) { } return; }
    if (a === 'wd' && d.part) { const it = P.bank.items.find(i => i.sid === sid), el = it && document.getElementById('bankq-' + it.uid), n = el ? Math.floor(+el.value) : NaN; if (!it || !(n >= 1 && n <= it.qty)) return log('Take between 1 and ' + (it ? it.qty : 1) + '.', '#ffb070'); send({ op: 'withdraw', item: sid, qty: n }); return; }   // #492: part of a stack; the server splits and moves in one step
    send({ op: a === 'dep' ? 'deposit' : 'withdraw', item: sid }); return;
  }
  if (a === 'train') { if (!d.k || !P.skills[d.k]) return; if (d.t !== undefined) TRUI[d.k] = +d.t; const q = trainQuoteUI(d.k); if (!q.ok) return log(q.reason, '#ffb070');
    send({ op: 'train', skill: d.k, upTo: trainTo(d.k) }); delete TRUI[d.k]; return; }   // a lesson to the value the player chose: the server prices it and takes the gold
  if (a === 'buy') { const n = Math.floor(+d.n || 1); if (!W.bought || GT > W.bought.until) W.bought = { had: {}, gold: SF.count(P.pack, 'gold') }; W.bought.until = GT + 6; if (W.bought.had[d.id] === undefined) W.bought.had[d.id] = SF.count(P.pack, d.id); send(n > 1 ? { op: 'buy', itemDef: d.id, qty: n } : { op: 'buy', itemDef: d.id }); try { snd('loot.coin'); } catch (x) { } }
  if (OW_QUEST_ACTS[a] && d.q) send({ op: 'quest', quest: d.q, act: OW_QUEST_ACTS[a] });
  if (OW_BEACON_ACTS[a]) send({ op: 'quest', quest: 'LQ1', act: OW_BEACON_ACTS[a] });   // MP-05-10c: Brann's Accept, Take a new wick, Claim reward   // MP-05-10: the quest panel's Accept, claim and practice-iron buttons
}
/* ---------- MP-06-02: secure player trade (docs/server/TRADE.md) ----------
   Tap another player and press Trade (within 3 m). Both see one window: what each side offers, the gold, and whether each has
   accepted. The server keeps the offers; nothing leaves a backpack until both accept the same offer, and any change takes both
   acceptances back. The page only names items by their server id and sends the revision it shows with Accept. */
const OW_TRADE_ACTS = new Set(['tropen', 'tradd', 'trrem', 'trgold', 'tracc', 'trunacc', 'trcan', 'trpet', 'trunpet', 'trhouse', 'trunhouse']);   // MP-08h-06: trhouse / trunhouse, your house's title deed   // UOR-3g: trpet / trunpet, a pet on your side
function owTradeOpen() {
  if (ONW.trade) return openPanel('trade');   // a trade covered by another window comes back (the server would only say "You are already trading")
  const t = P.sel; if (!t || t.kind !== 'remote') return log('Tap another player, then press Trade.', '#ffb070');
  if (P.ghost) return log('Ghosts cannot trade.', '#ffb070'); if (t.ghost) return log('You cannot trade with a ghost.', '#ffb070');
  if (dist(t, P) > 3) return log(`Walk up to ${t.name} to trade.`);
  owSend('trade', { op: 'open', nid: t.nid });
}
function owTrade(p) {
  const W = ONW;
  if (p.k === 'open' || p.k === 'state') {
    const fresh = !W.trade || W.trade.id !== p.id; W.trade = p;
    if (fresh) { log(`Trading with ${p.with.name}. Nothing changes hands until you both accept.`, '#e8d8b0'); try { snd('ui.open'); } catch (x) { } }
    if (PANEL !== 'trade') openPanel('trade'); else renderPanel(); return;
  }
  if (p.k === 'done') {
    if (W.trade && W.trade.id === p.id) { W.trade = null; if (PANEL === 'trade') closePanel(); }
    const list = l => (l || []).map(i => (i.qty > 1 ? i.qty + ' ' : '') + (SF.ITEMS[i.itemDef] ? SF.ITEMS[i.itemDef].n.toLowerCase() : i.itemDef)).join(', ') || 'nothing';
    const pets = l => (l || []).map(x => 'a tame ' + ((MON[x.type] && MON[x.type].n) || x.type).toLowerCase());   // UOR-3g
    const gave = list(p.gave), got = list(p.got), pg = p.pets ? pets(p.pets.gave) : [], pr = p.pets ? pets(p.pets.got) : [];
    const join = (s, extra) => extra.length ? (s === 'nothing' ? extra.join(', ') : s + ', ' + extra.join(', ')) : s;
    const hs = l => (l || []).map(x => 'the house ' + x.name);   // MP-08h-06
    const hg = p.houses ? hs(p.houses.gave) : [], hr = p.houses ? hs(p.houses.got) : [];
    log(`Trade done. You gave ${join(gave, pg.concat(hg))} and received ${join(got, pr.concat(hr))}.`, '#a0e0a0');
    if (hr.length) log('The house is yours, with everything in it. The locks are new: one key is in your backpack (or bank), the other in your bank.', '#9fd0ff');
    if (pr.length) { log('Your new pet follows you now. Feed it to keep it loyal.', '#9fd0ff'); if (p.pets.got.some(x => SF.SK.rideable(x.type))) log(SF.SK.RIDE_LINES.yours, '#9fd0ff'); } try { snd('loot.coin'); } catch (x) { } return;
  }
  if (p.k === 'closed') { if (W.trade && W.trade.id === p.id) { W.trade = null; if (PANEL === 'trade') closePanel(); } log(p.why || 'The trade is cancelled.', '#ffb070'); }
}
const owTradeItem = o => Object.assign(SF.newItem(o.itemDef, o.qty), o.props || {});
function owTradePanel() {
  const t = ONW && ONW.trade; if (!t) return null;
  const side = (s, mine) => (s.items.length ? s.items.map(o => { const it = owTradeItem(o); return `<div class="row">${rowIcon(it)}<span class="nm">${esc(iname(it))}</span>${mine ? btn('trrem', 'Take back', { s: o.id }) : ''}</div>`; }).join('') : (s.pets && s.pets.length) || s.house ? '' : '<p class="note">Nothing yet.</p>')   // "Nothing yet" only when no item, pet or house is offered
    + (s.pets || []).map(o => `<div class="row"><span class="nm">Pet: a tame ${esc(String(o.name).toLowerCase())}${o.loyal ? ' (' + esc(SF.SK.LOYALTY.labels[o.loyal] || '') + ')' : ''}</span>${mine ? btn('trunpet', 'Take back', { n: o.nid }) : ''}</div>`).join('')   // UOR-3g: the era's pet deed
    + (s.house ? `<div class="row"><span class="nm">Title deed: ${esc(s.house.name)} (${esc(String(s.house.plan).toLowerCase())} at ${+s.house.x}, ${+s.house.y}; ${esc(s.house.cond)}; ${+s.house.things} thing${s.house.things === 1 ? '' : 's'} inside stay with it; ${+s.house.purse} gold in its upkeep purse, ${+s.house.fee} a week)</span>${mine ? btn('trunhouse', 'Take back', {}) : ''}</div>` : '')   // MP-08h-06: a furnished house
    + `<div class="row"><span class="nm">${s.gold} gold</span></div>` + `<p class="note">${s.ok ? '✔ Accepted' : 'Not accepted yet'}</p>`;
  const offered = new Set(t.mine.items.map(o => o.id)), have = SF.count(P.pack, 'gold');
  const box = PANEL === 'trade' ? $('#trgold') : null, typed = box && box.dataset.t === String(t.id) && box.value !== box.dataset.g ? box.value : t.mine.gold;   // gold typed but not Set outlives a redraw: the other side's next change put the old sum back
  const petsOn = new Set((t.mine.pets || []).map(o => o.nid));   // UOR-3g: your pets beside you can go on your side (the server checks the rest)
  const pets = ONW.pets ? ents.filter(e => e.kind === 'pet' && e.online && !e.gone && !e.foreign && !e.summon && e.hp > 0 && !petsOn.has(e.nid))
    .map(e => `<div class="row"><span class="nm">${esc(e.name)}</span>${btn('trpet', 'Offer', { n: e.nid })}</div>`).join('') : '';
  const pack = P.pack.items.filter(i => i.sid && i.id !== 'gold' && SF.ITEMS[i.id] && SF.ITEMS[i.id].trade && !offered.has(i.sid))
    .map(i => `<div class="row">${rowIcon(i)}<span class="nm">${esc(iname(i))}</span>${SF.ITEMS[i.id].stack && i.qty > 1 ? btn('tradd', 'Offer 1', { s: i.sid, one: 1 }) : ''}${btn('tradd', i.qty > 1 ? 'Offer all' : 'Offer', { s: i.sid })}</div>`).join('') || '<p class="note">Nothing else in your backpack can be traded.</p>';
  const h = `<p class="note">Nothing changes hands until you both accept the same offer. Any change takes both acceptances back.</p>`
    + `<div class="sec">${esc(t.with.name)} offers</div>${side(t.theirs, false)}`
    + `<div class="sec">You offer</div>${side(t.mine, true)}`
    + `<div class="row"><span class="nm">Gold to offer (you carry ${have})</span><input id="trgold" type="number" min="0" max="${have}" step="1" data-t="${t.id}" data-g="${t.mine.gold}" value="${esc(String(typed))}" style="width:6em">${btn('trgold', 'Set', {})}</div>`
    + `<div class="acts">${t.mine.ok ? btn('trunacc', 'Undo accept', {}) : btn('tracc', 'Accept', {}, 'ac')}${btn('trcan', 'Cancel trade', {})}</div>`
    + `<div class="sec">Your backpack</div>${pack}`
    + (pets ? `<div class="sec">Your pets</div>${pets}` : '')
    + (t.myHouse && !t.mine.house ? `<div class="sec">Your house</div><div class="row"><span class="nm">${esc(t.myHouse.name)} (sold furnished: the new owner gets new keys)</span>${btn('trhouse', 'Offer title deed', {})}</div>` : '');   // MP-08h-06
  return ['Trade with ' + t.with.name, h];
}
PANELS.trade = owTradePanel;
function owTradeAct(a, d) {
  if (a === 'tropen') return owTradeOpen();
  const t = ONW.trade; if (!t) { if (PANEL === 'trade') closePanel(); return; }
  const send = p => owSend('trade', Object.assign({ id: t.id }, p));
  if (a === 'close' || a === 'trcan') { if (!send({ op: 'cancel' })) { ONW.trade = null; closePanel(); } return; }   // offline for a moment: the window still closes (the server ends the trade with the line)
  if (a === 'tradd') { const it = P.pack.items.find(i => i.sid === d.s); if (!it) return; send(d.one ? { op: 'add', item: d.s, qty: 1 } : { op: 'add', item: d.s }); return; }
  if (a === 'trrem') { send({ op: 'remove', item: d.s }); return; }
  if (a === 'trpet' || a === 'trunpet') { const nid = +d.n; if (Number.isSafeInteger(nid) && nid > 0) send({ op: a === 'trpet' ? 'pet' : 'unpet', pet: nid }); return; }   // UOR-3g
  if (a === 'trhouse') { if (t.myHouse) send({ op: 'house', house: t.myHouse.id }); return; }   // MP-08h-06
  if (a === 'trunhouse') { if (t.mine.house) send({ op: 'unhouse', house: t.mine.house.id }); return; }
  if (a === 'trgold') { const el = $('#trgold'), g = Math.floor(+(el && el.value) || 0); if (!(g >= 0)) return; send({ op: 'gold', gold: g }); return; }
  if (a === 'tracc') {   // gold typed but not Set yet: it goes on the table first, so nobody accepts an offer other than the one they wrote
    const el = $('#trgold'), g = el ? Math.floor(+el.value || 0) : t.mine.gold; if (g >= 0 && g !== t.mine.gold) { send({ op: 'gold', gold: g }); log(`You offer ${g} gold. Press Accept again if that is right.`, '#ffe08a'); return; }
    send({ op: 'accept', rev: t.rev }); return;
  }
  if (a === 'trunacc') { send({ op: 'unaccept' }); return; }
}
/* ---------- MP-05-10: the optional quests online (docs/server/QUESTS.md) ----------
   The server keeps each character's quest state and is told nothing but Accept / claim / more at the giver; the game's own quest
   blocks, journal, tracker and guide arrow draw from Q().guild, which mirrors what the server sent. */
const OW_QUEST_ACTS = { gqacc: 'accept', gqclaim: 'claim', gqmore: 'more', gqsell: 'sell' }, OW_BEACON_ACTS = { qaccept: 'accept', qwick: 'more', qturn: 'claim' };
/* MP-05-10c: the server's LQ1 is the game's beacon errand (Q().beacon 0 not taken, 1 taken (crabDead once the crab is down), 2 lit,
   3 paid, 4 past the gate — that last only on this page, as offline it is a notice) and is kept out of the guild quests */
function owQuestState(qs) {
  if (!qs || typeof qs !== 'object') return; const g = JSON.parse(JSON.stringify(qs)), L = g.LQ1, q = Q(); delete g.LQ1; delete g.COURT; if (qs.COURT) P.cx.abAud = { n: (qs.COURT.p || [])[0] | 0 }; q.guild = g; if (qs.S1 && qs.S1.s === 'done') P.cx.ledger = true;
  const p = L && L.p || []; q.beacon = !L ? 0 : L.s === 'done' ? Math.max(3, q.beacon || 0) : p[1] >= 1 ? 2 : 1; q.crabDead = !!L && (L.s === 'done' || p[0] >= 1); delete q.owed;
}
/* what you follow is kept on the page only: after a login or a server restart the errand line and its arrow were gone in the middle
   of a quest, so the work you took last is followed again */
function owTrackAgain() { const g = gqAll(), on = Object.keys(g).filter(id => GQD[id] && g[id].s === 'active').sort((a, b) => (g[b].at || 0) - (g[a].at || 0)); if (!P.cx.track && on.length) P.cx.track = on[0]; }
/* the same for a newcomer the king has sent on who had not reached the giver yet: after a login the errand line was empty and nothing
   said where to go. It is a suggestion, as at the audience (src/abeerdoom.js abAudience) */
function owRecAgain() { if (P.cx.track || !((P.cx.abAud || {}).n > 0)) return; const had = Object.keys(gqAll()).filter(id => GQD[id] && !GQD[id].auto && gq(id).s !== 'none');
  if (had.length) { if (ghActive() && !P.cx.recHide && !had.some(id => gq(id).s === 'active')) { LEAD.last = had[had.length - 1]; P.cx.track = gqNextLead(LEAD.last); } return; }   // nothing in hand: the next lead, as after a hand-in (2026-12-26: a returning Greenhand read only "Welcome back")
  const r = abFirstLead(); if (r) P.cx.track = r.q; }
/* the beacon beside you (game.js useBeacon): with the errand at the lighting step and a wick, the server lights it with that wick */
function owBeacon() {
  const q = Q(), w = P.pack.items.find(i => i.id === 'wick' && i.sid);
  if (q.beacon === 1 && q.crabDead && w) { owSend('item', { op: 'use', item: w.sid }); return; }
  useBeacon();   // only words in every other case (cold, crab alive, no wick, already lit)
}   // MP-05-10b: Holdfast's reward is Mara's supply ledger (game.js gqClaim d.reward.ledger)
/* PL-09-01: online a quest's giver is on the page only while in view, so the guide arrow and the journal use the post the server
   named in the welcome (givers: role, name, town, x, y) whenever they are not. Half a tile off: the markers draw a place at its tile's middle */
function owGiver(d) { const n = ONW && ONW.givers ? ONW.givers.find(g => gqGiver(d, g)) : null; return n ? { role: n.role, name: n.name, town: n.town, x: n.x - .5, y: n.y - .5, far: true } : null; }
function owQuest(p) {
  owQuestState(p.quests); if (p.id === 'LQ1') return owBeaconQuest(p); const d = GQD[p.id];
  if (d && d.auto) { if (p.ph === 'step' && p.ready) owOpeningPay(); if (p.ph === 'done') at(1.5, () => { if (!ONW) return; if (p.id === 'RM1') { log(OPENING_LINES.cap, '#ffe08a'); if (owBigOne()) return logKeep(OPENING_LINES.big, '#ffe08a', 30); } const o = questObjective(); if (o) logKeep(`Next: ${o.t}. Follow the golden arrow.`, '#ffe08a', 30); }); }
  if (p.msg) log(p.msg, p.ph === 'done' ? '#7ee08a' : p.ph === 'more' ? '#b6a68a' : '#ffe08a');
  if (p.ph === 'accepted') { if (d) P.cx.track = p.id; if (PANEL && P.talkTo && gqAway(p.id)) { ONW.left = P.talkTo.nid; closePanel(); } try { snd('quest.accept'); } catch (e) { } }
  if (p.ph === 'done') { if (P.cx.track === p.id) P.cx.track = null; if (d) for (const k of d.reward.pins || []) try { addPin(k); } catch (e) { } try { snd('quest.complete'); } catch (e) { } gqLead(p.id); }
  if (p.ph === 'step' && d) { const s = d.steps[p.i]; if (p.done && s) log(`${d.n}: ${stepShort(s)} — done.`, '#ffe08a'); if (p.ready && !d.auto) { const g = GUILDS.find(x => x.k === d.guild); log(`${d.n}: return to ${(d.giver || (g && g.who) || 'the mentor').split(',')[0]}.`, '#ffe08a'); } }
  if (PANEL) renderPanel(true); refreshHud();
}
function owBeaconQuest(p) {   // MP-05-10c: game.js qaccept / qwick / questCrabKilled / useBeacon / qturn, from what the server did
  if (p.ph === 'accepted') { log('Quest accepted: A Light for the Quay. You receive a dry wick.', '#ffe08a'); try { snd('quest.accept'); } catch (e) { } if (P.talkTo) say(P.talkTo, 'Lantern Road, north. Stick to the road.'); closePanel(); }
  if (p.ph === 'more') { log('The Quaywarden hands you another wick.', '#ffe08a'); closePanel(); }
  if (p.ph === 'step' && p.i === 0 && p.done) log('The wreck crab scuttles no more. Interact with the beacon to light it.', '#ffe08a');
  if (p.ph === 'step' && p.i === 1 && p.done) { const at = { x: LM.beacon.x + .5, y: LM.beacon.y + .5 }; FX.push({ k: 'puff', x: at.x, y: at.y, t0: GT, dur: 1 }); try { sndAt('world.beacon', at); } catch (e) { } log('The beacon catches and roars to life. Return to the Quaywarden.', '#ffe08a'); }
  if (p.ph === 'done') { try { snd('quest.complete'); } catch (e) { } log(p.msg || 'Quest complete: A Light for the Quay.', '#7ee08a'); log('Brine Road runs east to the gate. Past the gate pillars, full-loot wilderness rules begin.', '#ffb070'); }
  if (PANEL) renderPanel(true); refreshHud();
}
/* war mode online (v0.67): the stance is shown here; the server swings only while you are armed, and arming always takes the
   stance. Since v0.81 the server keeps the stance too (protocol v8 war { on }): it swings only in war mode, and peace stands the
   attack down there. */
function owToggleWar() {
  if (!ONW || !ONW.combat || P.ghost) return; P.war = !P.war; P.drawn = P.war;
  if (!P.war) P.armed = false; ONW.warAt = performance.now(); owSend('war', { on: P.war });
  log(P.war ? 'War mode.' : 'Peace mode.', P.war ? '#ff9a7a' : '#9fd0ff'); P.calmOn = null; refreshHud();
}
/* Attack (or Space): arm on the selected creature, else the nearest one in sight; again to stand down. The server decides the rest. */
function owToggleArm() {
  if (!ONW || !ONW.combat) return; if (P.ghost) return log('You cannot fight now.', '#ffb070');
  if (P.armed) { P.calmOn = owArmedOn(); P.armed = false; owSend('target', { nid: null }); log('Attack disarmed.'); refreshHud(); return; }
  if (P.sel && P.sel.kind === 'remote' && ONW.remotes.get(P.sel.nid) === P.sel) return owArmPlayer(P.sel);   // the PvP law: another character, chosen on purpose
  if (P.sel && owTheirPet(P.sel) && ONW.remotes.get(P.sel.nid) === P.sel) return owArmPet(P.sel);   // the PvP law, part 3c: someone else's pet, chosen on purpose
  if (P.sel && P.sel.folk && P.sel.fights && ONW.remotes.get(P.sel.nid) === P.sel) return owArmFolk(P.sel);
  if (P.sel && P.sel.guard && P.sel.side && ONW.remotes.get(P.sel.nid) === P.sel) return owArmSideGuard(P.sel);   // BW-07: a hired guard of the enemy side (the server says who may)   // MP-04-01c: Tobin or Hale, chosen on purpose
  let t = P.sel && P.sel.kind === 'mon' && P.sel.online && ONW.remotes.get(P.sel.nid) === P.sel ? P.sel : null;
  /* aim assist never picks someone's pet (part 3c) */
  if (!t) { let bd = 15; for (const e of ONW.remotes.values()) { if (e.kind !== 'mon' || e.ownedBy || !(e.hp > 0)) continue; const d = dist(e, P); if (d < bd && los(P, e)) { bd = d; t = e; } } t = errandFoe(t); }
  if (!t) return log('No creature in sight to attack.', '#ffb070');
  P.calmOn = null; owArmMon(t);   // arming takes the combat stance (war mode), on the server too
}
function owArmMon(t) { P.sel = t; t.nameUntil = GT + 3; P.war = true; P.drawn = true; P.armed = true; ONW.warAt = performance.now(); owSend('target', { nid: t.nid }); log(armedLine(t)); refreshHud(); }
const owArmedOn = () => P.sel && P.sel.kind === 'mon' ? P.sel : null;
/* game.js warDefend online: a creature that strikes at you while you stand in war mode with no target becomes your target. The rats
   that came with the first one bit for half a minute while the newcomer stood there, sword out, doing nothing (a full hour as a new
   player, 2026-12-25). Only creatures: a person, a pet or a guard is never armed on for you. */
function owWarDefend(a) {
  if (!ONW.combat || !P.war || P.armed || P.ghost || P.prep || P.held || !a || a.kind !== 'mon' || a.ownedBy || !(a.hp > 0) || a === P.calmOn || ONW.remotes.get(a.nid) !== a) return;
  const s = P.sel; if (s && s !== a && ((s.kind === 'mon' && s.hp > 0 && !s.gone) || s.kind === 'remote')) return;   // you chose someone else: keep them
  owArmMon(a); P.armAuto = a;   // game.js armMash: the next press of Attack keeps it
}
/* PvP (docs/design/PVP_LAW.md): arming on another character. Attacking an innocent is a crime, so it asks once (game.js armOn);
   a Greenhand neither harms nor is harmed (the server refuses too). Aim assist never picks a person. */
function owArmPlayer(t) {
  if (t.ghost) return log('No valid target.', '#ffb070');
  { const no = SF_GREENHAND.harmRefusal(ghActive(), !!t.gh); if (no) return log(no, '#ffb070'); }
  if ((t.noto || 'innocent') === 'innocent' && !owGuildEnemy(t) && !(P.armConfirm && P.armConfirm.t === t && GT < P.armConfirm.until)) { P.armConfirm = { t, until: GT + 4 }; return log(SF_LAW.LINES.confirm(String(t.name).split(',')[0]), '#ffb070'); }
  P.armConfirm = null; t.nameUntil = GT + 3; P.war = true; P.drawn = true; P.armed = true; ONW.warAt = performance.now(); owSend('target', { nid: t.nid }); log(armedLine(t)); refreshHud();
}
/* MP-04-01c: arming on the travelling merchant or his guard (offline you may attack townsfolk, src/law.js): both are innocent, so
   it is a crime and asks once, as for a person (game.js armOn) */
function owArmFolk(t) {
  if (!(t.hp > 0)) return log('No valid target.', '#ffb070');
  if (!(P.armConfirm && P.armConfirm.t === t && GT < P.armConfirm.until)) { P.armConfirm = { t, until: GT + 4 }; return log(SF_LAW.LINES.confirm(String(t.name).split(',')[0]), '#ffb070'); }
  P.armConfirm = null; t.nameUntil = GT + 3; P.war = true; P.drawn = true; P.armed = true; ONW.warAt = performance.now(); owSend('target', { nid: t.nid }); log(armedLine(t)); refreshHud();
}
/* BW-07: a side's hired guard: only that side's sworn enemies may strike it (war, not a crime, so no question); the server refuses the rest */
function owArmSideGuard(t) {
  if (!(t.hp > 0)) return log('No valid target.', '#ffb070');
  t.nameUntil = GT + 3; P.war = true; P.drawn = true; P.armed = true; ONW.warAt = performance.now(); owSend('target', { nid: t.nid }); log(armedLine(t)); refreshHud();
}
/* the PvP law, part 3c: someone else's pet or summon (another's tamed pet is drawn as a creature with its owner's name, another's
   summon as a pet marked foreign). Striking it is an attack on its owner, so an innocent owner's pet asks once, as a person does. */
const owTheirPet = e => !!e && e.online && !!e.ownedBy && e.ownedBy !== ONW.charId && (e.kind === 'mon' || (e.kind === 'pet' && e.foreign));
const owOwnerOf = t => { for (const e of ONW.remotes.values()) if (e.kind === 'remote' && e.characterId === t.ownedBy) return e; return null; };
function owArmPet(t) {
  if (!(t.hp > 0)) return log('No valid target.', '#ffb070');
  const o = owOwnerOf(t), on = t.name.replace(/'s .*$/, ''), pn = t.name.replace(/^.*?'s /, '');
  if (o) { const no = SF_GREENHAND.harmRefusal(ghActive(), !!o.gh); if (no) return log(no, '#ffb070'); }
  if ((!o || (o.noto || 'innocent') === 'innocent') && !(P.armConfirm && P.armConfirm.t === t && GT < P.armConfirm.until)) { P.armConfirm = { t, until: GT + 4 }; return log(SF_LAW.LINES.confirmPet(on, pn), '#ffb070'); }
  P.armConfirm = null; t.nameUntil = GT + 3; P.war = true; P.drawn = true; P.armed = true; ONW.warAt = performance.now(); owSend('target', { nid: t.nid }); log(armedLine(t)); refreshHud();
}
/* a tap online: select a creature or person under the finger (the offline tap does much more; online only selection exists) */
/* ---------- gathering online (MP-05-04): the server keeps the nodes and resolves every stroke; this is the game's own target panel,
   task bar and log lines, driven by what the server says (gather { k: 'start' | 'stroke' | 'survey' | 'stop' }) ---------- */
function owTapNode(w) {   // game.js tapWorld: a node or fishing water under the finger becomes the selection
  const tl = tallAt(w.wx, w.wy), tx = tl ? tl.x : Math.floor(w.x), ty = tl ? tl.y : Math.floor(w.y);
  const n = nodeAt(tx, ty); if (n) { P.sel = n; return true; }
  if (fishWater(tx, ty) && findTool('rod')) { P.sel = { kind: 'node', x: tx, y: ty, t: T.WA, skill: 'fishing', name: 'fishing water' }; return true; }
  return false;
}
const owNodeReach = n => n.skill === 'fishing' ? 8 : 2, owNodeDist = n => Math.hypot(n.x + .5 - P.x, n.y + .5 - P.y);
/* Interact (E, the Gather button): game.js interact for what is online — the selected node in reach, else the nearest one, else water */
/* the interact key (E) and the Interact button: the door beside you (a house's or the world's, MP-05-01b), else what game.js interact
   would do online: the selection in reach, remains, a counter, or gathering (MP-05-04). The button went straight to owInteract,
   so on a phone no door opened from it. */
function owInteractNear() {
  if (P.ghost && owNearShrine()) return owInteract();   // the dead at a shrine or a healer: be restored, whatever door is near
  const hd = hsNearDoor(), dr0 = nearDoor(), dr = hd && (!dr0 || Math.hypot(hsDoorMid(hd.door)[0] - P.x, hsDoorMid(hd.door)[1] - P.y) <= doorDist(dr0)) ? null : dr0, dd = hd && !dr ? Math.hypot(hsDoorMid(hd.door)[0] - P.x, hsDoorMid(hd.door)[1] - P.y) : dr ? doorDist(dr) : 0, door = hd && !dr ? hd.door : dr;
  const sel = P.sel, nearSel = sel && ((sel.kind === 'node' && !sel.auto && owNodeDist(sel) <= owNodeReach(sel)) || ((sel.kind === 'corpse' || sel.kind === 'npc') && sel.online !== false && dist(sel, P) <= 2.5 && !doorAfter(sel, door, dd)));
  const first = nearSel || !!errandPerson() || (dd > 0 && owNearerThan(door, dd));
  if (hd && !dr && !first) hsUseDoor(hd); else if (dr && !first) owUseDoor(dr); else owInteract();
}
/* as game.js nearerThanDoor: a keeper, a body, a chest or a station at least as near as the door comes first, so Interact beside a
   shopkeeper talks to them and does not swing the shop's door; an open door waits for those on your side of it (doorYields) */
function owNearerThan(dr, dd) {
  if (wayDoorShut(dr)) return false;
  const k = owNearest(); if (k && dist(k, P) <= doorYields(dr, dd, k.x, k.y)) return true;
  if (ONW.chests) for (const c of CHESTS.values()) { const d = Math.hypot(c.x + .5 - P.x, c.y + .5 - P.y); if (d <= 2 && d <= doorYields(dr, dd, c.x + .5, c.y + .5)) return true; }
  if (ONW.craft) for (const s of STATIONS) { const d = Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y); if (d <= 2.2 && d <= doorYields(dr, dd, s.x + .5, s.y + .5)) return true; }
  return false;
}
/* QA-19 (QA PR #708): online, the target card's own button acts on the selected target only (game.js targetAction offline). The
   server still decides every counter, body and stroke; this only keeps the click from reaching a door, station, chest or node
   that happens to be beside you. E stays owInteractNear. */
function owTargetAction() {
  if (!ONW) return; const t = P.sel;
  if (!t || t === P || t.gone) return log('Select someone or something first.', '#ffb070');
  if (AIM) AIM = null;
  if (t.kind === 'npc') {
    const nm = String(t.name || 'them').split(',')[0], counter = t.keeper || (t.stall && t.life && t.life.goal && t.life.goal.act !== 'travel');
    if (dist(t, P) > (counter ? OW_COUNTER_REACH : 2.5)) return log(`Walk up to ${nm} first.`, '#ffb070');
    if (!los(P, t)) return log(`You cannot see ${nm} from here.`, '#ffb070');
    if (counter) return owOpenCounter(t);
    if (t.downed || (t.saw && GT - t.saw.t < OW_SAW_S)) return owFolkTalk(t);
    if (P.ghost) return; if (t.guard) return owGuardTalk(t); if (t.folk) return owFolkTalk(t);   // a guard or a townsperson has a word for you, as a double-click gets
    return log(`${nm} has nothing for you.`);
  }
  if (t.kind === 'corpse') { if (!t.online) return log('The remains are gone.', '#ffb070'); return owTouchRemains(t); }
  if (t.kind === 'node') {
    if (P.ghost) return; if (!ONW.gather) return log('Gathering is not online on this server.', '#ffb070');
    if (owNodeDist(t) > owNodeReach(t)) return log('Move closer to the ' + (t.skill === 'mining' || t.skill === 'lumberjacking' ? nodeLabel(t) : t.name) + '.', '#ffb070');
    return owGatherAt(t);
  }
  log('Nothing to do with that here.', '#ffb070');
}
/* nothing selected: the nearest body with something in it (2 m) or keeper (2.5 m), as offline (game.js interact) */
function owNearest() {
  let best = null, bd = 9;
  for (const e of ents) { if (e.gone || !(e.kind === 'corpse' ? e.online && !e.chestKey && (e.full || e.cont.items.length) : e.kind === 'npc' && e.keeper)) continue; const d = dist(e, P); if (d <= (e.kind === 'corpse' ? 2 : 2.5) && d < bd) { bd = d; best = e; } }
  return best;
}
function owInteract(survey) {
  if (ONW && P.ghost && !survey && typeof bwNearStone === 'function') { const bs = bwNearStone(2.5); if (bs) return owBannerOpen(bs); }   // BW-08: a ghost at its side's stone asks the healer
  if (ONW && P.ghost && !survey) { if (owNearShrine()) owSend('resurrect', { at: 'shrine' }); else log('Walk to a shrine or healer to be restored. Follow the golden arrow.', '#ffe08a'); return; }   // game.js interact
  if (!ONW || P.ghost) return;
  if (!survey) { const b = ownBodyNear(); if (b) { P.sel = b; return owTouchRemains(b); } }   // game.js interact: your own fallen body first
  const was = P.sel, away = !survey && was && ((was.kind === 'corpse' && was.online && dist(was, P) > 2.2) || (was.kind === 'npc' && was.keeper && dist(was, P) > OW_COUNTER_REACH)), sel = away || (!survey && was && was.auto && (owNearest() || atStation())) ? null : was;   // still selected, but out of reach: what is beside you comes first, as game.js interact
  if (!survey && sel && sel.kind === 'corpse' && sel.online) return owTouchRemains(sel);
  if (!survey && !(sel && (sel.kind === 'corpse' || sel.kind === 'npc') && dist(sel, P) <= 2.5) && !shipFishing() && shipInteract()) return;   // UOR-6: board, the hold, go ashore (src/ships.js)
  if (!survey) { const n = errandPerson(); if (n && n.keeper) { P.sel = n; return owOpenCounter(n); } }   // game.js interact: the errand's own person first, whoever stands nearer or is still selected across the square
  if (!survey && sel && sel.kind === 'npc' && !stationFirst(sel) && !errandHere(sel) && (sel.keeper || (sel.stall && sel.life && sel.life.goal && sel.life.goal.act !== 'travel'))) return owOpenCounter(sel);   // MP-04-01d: the merchant's stall too
  if (!survey && typeof bwNearStone === 'function') { const bs = bwNearStone(2.5); if (bs) return owBannerOpen(bs); }   // BW-02: a banner stone beside you
  if (!survey && typeof altInteract === 'function' && altInteract()) return;   // SBX-10: a blood altar's slab beside you (what state it is in)
  if (!survey && wpInteract()) return;   // a wild place's words (src/wildplaces.js)
  if (!survey && typeof bwNearStd === 'function') { const sd = bwNearStd(2); if (sd) return owStdOpen(sd); }   // BW-06: a standard (pedestal, plinth or ground) beside you
  if (!survey && ONW.bannerOn && owTrapNear(1.5)) return openPanel('bwtraps');   // BW-08b: a side trap you can see beside you
  if (!survey) {   // game.js interact → annInteract: a sealed way, a public moongate, a signpost
    if (frontierInteract()) return; const g = ONW.voyages ? annNearGate(3.1) : null; if (g) return annOpenGate(g);
    const s = annNearSign(2.2); if (s) return log('The sign reads: ' + signText(s.lines.join(' · ')), '#e8d8b0');
  }
  if (!survey && nearBeacon()) return owBeacon();   // MP-05-10c: game.js interact → useBeacon
  if (!survey && ONW.chests && owSnareNear()) return owDeviceAbil('untrap');   // game.js interactExtra: a snare you have found beside you
  if (!survey && ONW.chests && owDevice()) return;   // MP-05-09b: a lever or a chest beside you (game.js interactExtra, src/liarskeep.js lkInteract)
  if (!survey && !(sel && sel.kind === 'node' && owNodeDist(sel) <= owNodeReach(sel))) {   // game.js interact: the nearest body or keeper beside you, before the station, the tree and the rock (your own body in a wood used to give you the tree)
    const k = owNearest(), st = k && k.kind === 'npc' ? nearestStation(['forge', 'anvil', 'bench', 'still', 'fire', 'spin', 'loom']) : null;
    if (k && !errandHere(k) && !(st && Math.hypot(st.x + .5 - P.x, st.y + .5 - P.y) < dist(k, P))) { P.sel = k; return k.kind === 'corpse' ? owTouchRemains(k) : owOpenCounter(k); }
  }
  if (!survey && !(sel && sel.kind === 'node' && owNodeDist(sel) <= owNodeReach(sel)) && SHRINES.some(s => Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y) <= 2.2)) return owSend('resurrect', { at: 'bind' });   // game.js interact: beside a shrine your soul is bound there
  if (!survey && !(sel && sel.kind === 'node' && owNodeDist(sel) <= owNodeReach(sel)) && roadInteract()) return;   // a wreck on the cart road beside you
  if (!survey && ONW.craft && !(sel && sel.kind === 'node' && owNodeDist(sel) <= owNodeReach(sel))) { const st = nearestStation(['forge', 'anvil', 'bench', 'still', 'fire', 'spin', 'loom']); if (st) return openCraft(st.k, !!st.home); if (typeof fnStationRefused === 'function' && fnStationRefused()) return; }   // MP-05-05: game.js interact; SBX-1b: home stations
  if (!ONW.gather) return log('Gathering is not online on this server.', '#ffb070');
  if (sel && sel.kind === 'node') { if (owNodeDist(sel) <= owNodeReach(sel)) return owGatherAt(sel, survey); if (survey) return log('Move within 2 m.'); }
  if (survey) return log('Select a rock face or a tree to survey.');
  { const n = errandNode(); if (n) { P.sel = n; return owGatherAt(n); } }   // game.js interact: what the errand asks for first
  for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const n = nodeAt(Math.floor(P.x) + dx, Math.floor(P.y) + dy); if (n && owNodeDist(n) <= 2) { P.sel = n; return owGatherAt(n); } }
  for (let r = 1; r <= 7; r++) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = Math.floor(P.x + Math.cos(a) * r), y = Math.floor(P.y + Math.sin(a) * r); if (fishWater(x, y) && findTool('rod')) { const n = { kind: 'node', x, y, t: T.WA, skill: 'fishing', name: 'fishing water', auto: true }; P.sel = n; return owGatherAt(n); } }   // auto: water nobody chose, so a ferryman beside you comes before it next time
  if (sel && sel.kind === 'node') return log('Move closer to the ' + (sel.skill === 'mining' || sel.skill === 'lumberjacking' ? nodeLabel(sel) : sel.name) + '.');
  if (owInteractRest()) return;
  if (away) return was.kind === 'corpse' ? owTouchRemains(was) : owOpenCounter(was);   // nothing here: how far the one you chose is
  log(nothingHere());
}
/* nothing else beside you: whoever stands within reach has a word for you, and a body opens or is said to be bare. The button shows
   for both, and it used to answer "Step closer" to a guard at your elbow and "Nothing to interact with here" over your own kill */
function owInteractRest() {
  const near = [...ents].filter(e => !e.gone && !e.hidden && ((e.kind === 'npc' && (e.guard || e.folk) && dist(e, P) <= 2.5) || (e.kind === 'corpse' && e.online && !e.chestKey && dist(e, P) <= 2))).sort((a, b) => dist(a, P) - dist(b, P))[0];
  if (!near) return false; P.sel = near;
  if (near.kind === 'npc') { if (near.guard) owGuardTalk(near); else owFolkTalk(near); } else if (near.mon && !near.skinned && !near.quest) owOpenRemains(near);
  else log(`Nothing is left on the ${near.name}.`);
  return true;
}
function owGatherAt(n, survey) { ONW.gatherNode = n; owSend('gather', { op: survey ? 'survey' : 'start', x: n.x, y: n.y }); }
/* the node as the server holds it: RES drives the stump and spent-face art and the target panel (null: forget it, it is full again) */
function owNode(x, y, o) {
  const k = y * W + x;
  if (!o) { RES.delete(k); return; }
  const was = RES.get(k) || {}; RES.set(k, { gen: o.gen ?? was.gen ?? 0, n: o.n, max: o.max ?? was.max ?? Math.max(1, o.n), t: o.n > 0 ? 0 : GT + (o.left ?? 3600), spec: was.spec });
}
function owGather(p) {
  const n = ONW.gatherNode && ONW.gatherNode.x === p.x && ONW.gatherNode.y === p.y ? ONW.gatherNode : nodeAt(p.x, p.y) || { kind: 'node', x: p.x, y: p.y, t: T.WA, skill: 'fishing', name: 'fishing water' };
  const rw = p.skill === 'mining' || p.skill === 'lumberjacking', nm = () => rw ? nodeLabel(n) : n.name;
  if (p.k === 'start') {
    if (p.node) owNode(p.x, p.y, p.node);
    if (p.op === 'carve' || p.op === 'kindling') { P.task = { kind: 'ow' + p.op, online: true, label: p.op === 'carve' ? 'Carving' : 'Cutting kindling', t0: GT, t1: GT + p.dur, still: true, x0: P.x, y0: P.y }; faceToward(P, p.x + .5, p.y + .5); owTurn(); return; }   // MP-05-04b / MP-05-05b
    const label = p.op === 'survey' ? (p.skill === 'mining' ? 'Surveying' : 'Reading the grain') : p.skill === 'forage' ? 'Foraging' : p.skill === 'fishing' && p.tier === SF_DEEPSEA.TIER ? 'Deep-sea fishing' : SF.SKILL[p.skill].n;
    P.task = { kind: p.op === 'survey' ? 'survey' : 'gather', online: true, node: n, label, t0: GT + (p.wait || 0), t1: GT + (p.wait || 0) + p.dur, still: true, x0: P.x, y0: P.y }; faceToward(P, p.x + .5, p.y + .5); owTurn();
    if (p.skill === 'fishing' && p.op !== 'survey') try { snd('fish.cast', { key: 'P' }); } catch (e) { }
    return;
  }
  if (p.k === 'stop') { P.task = null; if (p.reason) log(p.reason, '#ffb070'); return; }
  if (p.k === 'survey') {
    owNode(p.x, p.y, { gen: p.gen, n: p.n, max: p.max }); P.task = null;
    P.cx.survey[p.y * W + p.x] = { gen: p.gen, id: p.id || null }; const label = nodeLabel(n); if (p.id) P.cx.vein = { x: p.x, y: p.y, n: cap1(label) };
    const gnd = typeof p.ground !== 'number' ? '' : p.ground > 0 ? ` The ground around it has about ${p.ground} more in it.` : ' ' + SF.bankDry(p.skill, p.groundLeft || 0);   // SF.BANK (game.js TASKS.survey)
    log((p.id ? `${cap1(label)}: ${p.n} of ${p.max} strokes left.` : `An ${label}: ${p.n} of ${p.max} strokes left. You cannot yet tell what it holds.`) + gnd, '#e8d8b0');
    return;
  }
  if (p.k === 'carved' || p.k === 'kindling' || p.k === 'camp') return owCampNews(p);   // MP-05-04b / MP-05-05b
  if (p.k !== 'stroke') return;
  P.task = null; const at = { x: p.x + .5, y: p.y + .5 };
  if (p.node) owNode(p.x, p.y, p.node);
  if (rw) {
    if (p.hit && p.item) { log(`You ${p.skill === 'mining' ? 'break loose' : 'fell'} ${p.qty} ${SF.ITEMS[p.item].n.toLowerCase()}${p.skill !== 'mining' && p.qty > 1 ? 's' : ''}${p.rare ? '!' : '.'}`, p.rare ? '#ffe08a' : undefined); if (p.shards) log('Two iron shards come away with it.'); else if (p.shardsLost) log('Two iron shards fell away: no room.', '#a8a8a8'); }
    else log({ lumberjacking: 'You chop but get nothing usable.', mining: 'You break loose rock but no ore.' }[p.skill]);
    try { sndAt(p.skill === 'mining' ? 'gather.mine' : 'gather.chop', at); } catch (e) { }
  } else if (p.skill === 'fishing') {
    if (p.full) log(p.full, '#ffb070'); else if (!p.hit) log('Nothing bites.'); else if (p.deep && typeof dsOnlineNews === 'function') dsOnlineNews(p); else { log('You land a brine perch.'); try { snd('fish.catch', { key: 'P' }); } catch (e) { } }
  } else { log(`You gather ${p.qty} ${SF.ITEMS[p.item].n.toLowerCase()}${p.tier ? ' (grade ' + (p.tier + 1) + ')' : ''}.`); try { sndAt('gather.forage', at); } catch (e) { } }
  if (p.broke) log(p.broke === 'rod' ? 'Your fishing rod snaps.' : 'Your ' + SF.ITEMS[p.broke].n.toLowerCase() + ' breaks.', '#ff6a5a');
  if (p.exhausted) { log('The ' + nm() + ' is exhausted.'); if (p.skill === 'lumberjacking') try { sndAt('gather.treefall', at, { delay: .25 }); } catch (e) { } }
}
/* ---------- carving and campfires online (MP-05-04b / MP-05-05b): game.js skin / finishSkin and campUse, decided by the server
   (gather { k: 'carved' | 'kindling' | 'camp' }); the Carve button sends item { op: 'carve', from }, Camping and Light gather { op: 'camp' } ---------- */
function owCarve() {
  const c = P.lootOpen || P.sel; if (P.ghost) return log('You are a ghost: your hands pass through the remains.', '#ffb070');
  if (!c || c.kind !== 'corpse' || !c.online || !c.mon) return log('Stand by the remains.');
  if (dist(c, P) > 2.2) return log('Move within 2 m.');
  owItemCmd('carve', { from: c.nid });
}
function owCamp() { if (P.ghost) return log('Ghosts cannot do that.', '#ffb070'); owSend('gather', { op: 'camp' }); }
const owPartList = l => (l || []).map(([id, q]) => q + ' ' + (SF.ITEMS[id] ? SF.ITEMS[id].n.toLowerCase() : id)).join(', ');
function owCampNews(p) {
  if (p.k === 'carved') {
    P.task = null; const e = ONW.remotes.get(p.from); if (e) e.skinned = true;
    try { sndAt('skin.cut', e || P); } catch (x) { }
    log('You carve the ' + (MON[p.mon] ? MON[p.mon].n : 'remains') + (p.items && p.items.length ? ': ' + owPartList(p.items) + '.' : '.'));
    if (p.left && p.left.length) log('Your pack is full: ' + owPartList(p.left) + ' left on the ground.', '#ffb070');
    renderPanel(); refreshHud(); return;
  }
  if (p.k === 'kindling') { P.task = null; log(p.left ? 'You cut some kindling, but your pack is full: it is left on the ground.' : 'You cut some kindling.', p.left ? '#ffb070' : undefined); return; }
  const M = { lit: ['The kindling catches. You can cook here; stay close and the camp will be secure.', '#ffd090'], fail: ['You fail to ignite the campfire.', '#a8a8a8'],
    wait: [`Stay by your fire a little longer (${p.left} s) and the camp will be secure.`], made: ['You feel it would be safe to rest here. You make camp; you will wake here.', '#9fd0ff'],
    secure: [p.bedroll === false ? 'Your camp is secure. With a bedroll you could make camp here.' : 'Your camp is now secure. Use your bedroll beside the fire to make camp.', '#9fd0ff'], out: ['Your campfire dies down.', '#a8a8a8'], doused: [SF_WEATHER.DOUSED, '#a8a8a8'] }[p.ph];   // SBX-13: rain put it out
  if (M) log(M[0], M[1]);
}
/* ---------- Poisoning online (MP-05-02c): the game's own Poisoning panel; the server checks the potion and the target, times the
   2 s of work, rolls the skill and loads the blade or the food (combat { k: 'coat', ph: 'begin' | 'stop' | 'done' | 'spent' }) ---------- */
function owPoisonApply(d) {
  if (P.ghost) return log('Ghosts cannot handle items.', '#ffb070');
  const pot = P.pack.items.find(i => i.uid === +d.u); if (!pot || !pot.sid) return log('That poison is gone.', '#ffb070');
  if (d.t === 'weapon') owItemCmd('poison', { item: pot.sid });
  else { const f = P.pack.items.find(i => i.uid === +d.t); if (!f || !f.sid) return log('That food is gone.', '#ffb070'); owItemCmd('poison', { item: pot.sid, into: f.sid }); }
  try { closePanel(); } catch (e) { }
}
function owCoatNews(p) {
  if (p.ph === 'begin') P.task = { kind: 'poison', online: true, label: 'Applying poison', t0: GT, t1: GT + (p.dur || 2), still: true, x0: P.x, y0: P.y };
  if (p.ph === 'charge') { const w = P.equip.weapon; if (w && w.venom) w.venom.charges = p.charges; return; }   // the name's venom count
  if (p.ph === 'spent') { const w = P.equip.weapon; if (w) delete w.venom; }
  if (p.ph === 'stop') { const had = P.task && P.task.kind === 'poison'; P.task = null; if (had && p.msg) log(p.msg, '#ffb070'); return; }   // the page may have said it already (moving)
  if (p.ph === 'done') P.task = null;
  if (p.msg && p.ph !== 'begin') log(p.msg, p.ph === 'spent' ? '#a8a8a8' : p.success ? '#7be07b' : '#ffb070');
}
/* ---------- crafting online (MP-05-05): the game's own crafting panel and repair button; the server checks, rolls and keeps
   everything (craft { k: 'start' | 'made' | 'repaired' | 'stop' }), the page shows the task bar, the log lines and the sounds ---------- */
const OW_CRAFT_UI = new Set(['ccat', 'crec', 'cback', 'cmat', 'csec', 'cn', 'cmark', 'cwf', 'cwfav']);   // the crafting window's own pages (CRAFT-14a: src/craft-ui.js)
function owCraftAct(a, d) {
  if (P.ghost) return log('Ghosts cannot craft.', '#ffb070');
  if (a === 'cmake') { const r = CUI && SF.RECIPE[CUI.rid]; if (!r) return; const o = { op: 'make', rid: r.id, n: Math.max(1, Math.min(20, +d.n || 1)), mark: !!P.cx.mark }; if (r.prim && CUI.mat) o.mat = CUI.mat; if (r.sec && CUI.sec) o.sec = CUI.sec; owSend('craft', o); return; }
  if (a === 'repair') { const sid = owSidOf(d.u); if (sid) owSend('craft', { op: 'repair', item: sid }); return; }
  if (a === 'abil') { if (d.id === 'scribe') SF.SK.addInscription(); return openCraft(d.id === 'scribe' ? 'scribe' : 'map'); }   // Cartography and Inscription are made where you stand
}
function owCraft(p) {
  if (p.k === 'start') {
    const r = p.rid && SF.RECIPE[p.rid], label = p.op === 'repair' ? 'Repairing' : r ? `${recipeName(r)}${p.left > 1 ? ' · ' + p.left + ' left' : ''}` : 'Crafting';
    P.task = { kind: p.op === 'repair' ? 'repair' : 'craft', online: true, r: p.rid, label, t0: GT + (p.wait || 0), t1: GT + (p.wait || 0) + p.dur, still: true, x0: P.x, y0: P.y }; return;
  }
  if (p.k === 'stop') { P.task = null; if (p.reason) log(p.reason, '#ffb070'); if (PANEL === 'craft') renderPanel(); return; }
  if (p.k === 'repaired') {
    P.task = null; const nm = SF.ITEMS[p.itemDef] ? SF.ITEMS[p.itemDef].n : 'It';
    log(p.success ? `${nm}: repaired to ${p.maxc}/${p.maxc}.` + (p.lost ? ` The maximum drops by ${p.lost}.` : ' The maximum holds.') : 'The repair fails and the kit is used up.', p.success ? '#7ee08a' : '#ffb070'); return;
  }
  if (p.k !== 'made') return;
  const r = SF.RECIPE[p.rid]; P.task = null;
  if (r) try { craftSound(r, p.success); } catch (e) { }
  if (p.success && p.item) { const it = Object.assign(SF.newItem(p.item.itemDef, p.item.qty), p.item.props || {}); log(`You make ${it.qty > 1 ? it.qty + ' × ' : ''}${SF.itemName(it).toLowerCase()}${p.exceptional ? ' — exceptional work!' : '.'}`, p.exceptional ? '#ffe08a' : '#e8e2d2'); }
  else if (!p.success) log('You fail and lose ' + (p.lost || []).map(l => l.qty + ' ' + SF.ITEMS[l.itemDef].n.toLowerCase()).join(', ') + '.', '#ffb070');
  if (p.broke) log('Your ' + SF.ITEMS[p.broke].n.toLowerCase() + ' wear out and break.', '#ff6a5a');
  if (typeof p.mana === 'number') P.mana = p.mana;
  if (PANEL === 'craft') renderPanel();
}
const owNearShrine = () => SHRINES.some(z => Math.hypot(z.x + .5 - P.x, z.y + .5 - P.y) <= 2.5) || ents.some(e => e.keeper && e.role === 'healer' && dist(e, P) <= 2.4);   // a shrine, or a healer at their post: the server's reach (world.ts COMBAT.shrineReach)
function owTap(sx, sy) { if (HSU.on && hsTap(sx, sy)) return true;   /* MP-08h-02: surveying, a tap moves the house's ghost */ if (AIM && (AIM.kind === 'flask' || AIM.kind === 'blink' || AIM.kind === 'herd' || AIM.kind === 'ship')) { const w = screenToWorld(sx, sy); if (Math.hypot(w.x - P.x, w.y - P.y) > AIM.range) { log('Out of range.', '#ffb070'); return true; } AIM.fn({ x: w.x, y: w.y }); return true; }   /* MP-05-03b: a flask takes the tap */ const w = screenToWorld(sx, sy), hits = hitEnts(w.wx, w.wy).filter(e => e.kind === 'mon' || e.kind === 'pet' || e.kind === 'remote' || (e.kind === 'corpse' && e.online) || (e.kind === 'npc' && (e.keeper || e.folk || e.guard))); if (P.held && ONW.magic) return owHeldTap(hits, w); /* MP-05-06: a held spell takes the tap */ if (!hits.length) { if (!doorTapNear(w) && signTap(w)) return true; if (shipTap(w)) return true; /* UOR-6: a tap on a ship */ if (roadTap(w)) return true; /* a wreck on the cart road */ const hd = hsDoorAtScreen(w.wx, w.wy); if (hd) return hsUseDoor(hd);   /* MP-08h-03: a house's door */ const dr = doorAtScreen(w.wx, w.wy); if (dr) { if (doorDist(dr) <= 2.2) return owUseDoor(dr); log('Walk up to the door.'); return true; } return ONW.gather ? owTapNode(w) : false; } { const again = P.sel === hits[0] && performance.now() - (P._selAt || 0) < 700; P.sel = hits[0]; P._selAt = performance.now(); if (again && ONW.pets && typeof rideDbl === 'function' && rideDbl(hits[0])) return true; }   /* 2026-12-19: double-click your own horse to mount it (src/mounts.js rideDbl) */ P.sel = hits[0]; if (hits[0].kind === 'corpse') { if (ONW.items) owTouchRemains(hits[0]); return true; } if (hits[0].kind === 'npc') { P.sel.nameUntil = GT + 3; if (hits[0].guard) owGuardTalk(hits[0]); else if (hits[0].folk) owFolkTalk(hits[0]); else owOpenCounter(hits[0]); return true; } P.sel.nameUntil = GT + 3; return true; }
/* the online bar: where you are, who is near, the connection, and the way out */
function owBar() {
  if (!ONW) return; let el = $('#owbar');
  if (!el) { el = document.createElement('div'); el.id = 'owbar'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const L = ONW.L, st = L.status === 'connected' ? 'Online' : L.status === 'ended' ? 'Disconnected' : L.status === 'waiting' ? 'Waiting in line' : 'Reconnecting…';
  owLine(L); owNet(L);
  const html = `<span class="ondot ${onEsc(L.status)}"></span><b>${st}</b>${ONW.items ? '<button type="button" class="ccb sm" data-a="bag">Bag</button><button type="button" class="ccb sm" data-a="eqwin">Gear</button>' : ''}${ONW.magic ? '<button type="button" class="ccb sm" data-ow="spells">Spells</button>' : ''}${ONW.items && !(P && P.ghost) ? '<button type="button" class="ccb sm" data-a="skills">Skills</button>' : ''}${L.rtt != null ? `<span class="owms">${L.rtt} ms</span>` : ''}${P && P.ghost ? `<span class="owghost">Ghost</span>${owNearShrine() ? '<button type="button" class="ccb sm pri" data-ow="res-shrine">Be restored</button>' : ''}${P.report && P.report.online ? `<button type="button" class="ccb sm" data-ow="report">Report murder by ${onEsc(P.report.name)}${P.report.more ? ' (+' + P.report.more + ')' : ''}</button>` : ''}` : ''}${guestNow() ? '<button type="button" class="ccb sm pri" data-ow="keep" title="You are a guest: add your email to keep this character">Keep</button>' : ''}<button type="button" class="ccb sm" data-a="hpopen">Help</button><button type="button" class="ccb sm" data-ow="opts">Options</button><button type="button" class="ccb sm" data-ow="leave">Leave<span class="owlw"> world</span></button>`;
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }   // rebuild only on change: a rebuild under a finger (many messages a second) swallowed the tap on Leave
}
/* away so long that the character left the world, and the realm is full now: the waiting line over the game */
/* a window button on the online bar shuts the window it opened when that window is up already (playtest 2026-12-24: a second tap did nothing) */
const OW_BAR_WIN = { bag: 'bag', skills: 'skills', hpopen: 'helppage', spells: 'spells', opts: 'menu' };
function owBarShut(b) {
  if (!b || !b.closest('#owbar')) return false; const k = b.dataset.a || b.dataset.ow;
  if (k === 'eqwin') { toggleCharacter(); return true; }   // as the C key: covered by another window it comes forward, on top it shuts
  if (!OW_BAR_WIN[k] || PANEL !== OW_BAR_WIN[k] || $('#panel').hidden) return false;
  ACT.close(); return true;
}
function owLine(L) {
  let el = $('#owline'); if (L.status !== 'waiting') { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'owline'; document.body.appendChild(el); }
  onHtmlOnce(el, `<div class="owendbox"><h2>The realm is full</h2>${onLineHtml(L, '<button type="button" class="ccb" data-ow="leave">Leave the line</button>')}</div>`);
}
function owEnded(note) {
  if (!ONW) return; owBar(); let el = $('#owend');
  if (!el) { el = document.createElement('div'); el.id = 'owend'; document.body.appendChild(el); }
  el.innerHTML = `<div class="owendbox"><h2>Disconnected</h2><p>${onEsc(note || 'The connection to the server ended.')}</p><button type="button" class="ccb pri big" data-ow="leave">Back to your characters</button>${sfDiscordHtml('Tell us on Discord')}</div>`;
}
function owLeave() {
  try { sessionStorage.setItem('shardfall.left', JSON.stringify(owLeftNote())); } catch (e) { try { sessionStorage.removeItem('shardfall.left'); } catch (x) { } }
  const L = ONW && ONW.L; if (L) { onLineLeave(L); L.stop = true; try { if (L.ws) L.ws.close(1000, 'leave'); } catch (e) { } } location.assign('/?online=left'); }
/* online, only walking is live: other keys and HUD actions are held back here, before the offline handlers see them */
addEventListener('keydown', e => { if (!ONW || e.target.matches('input,select,textarea') || e.target.isContentEditable) return;
  if (typeof HSU !== 'undefined' && HSU.on && /^(r|R|Enter|\[|\])$/.test(e.key)) return;   // placing a house: Turn (R), Place (Enter), the rod's plans ([ ]) belong to src/housing-ui.js, registered after this
  if (typeof kbMoveDir === 'function' && (kbMoveDir(e) || kbSprintHit(e))) return;   // walking and running keys (Options > Controls) pass, whatever they are
  if (typeof inputResolve === 'function' && inputResolve(e)) return;   // controls stage 1: a binding (every spell, ability, window, slot, Q, F, E, R, Space, Tab, 1 2 3) goes on to the game's key handler, whose resolver runs it through its online adapter (src/keys.js inputOnline): never an offline rule
  if (ONW.items && (e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.metaKey && !e.altKey) { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) uiOpen('bag'); refreshHud(); return; }   // I: the backpack too, online
  if (e.key === 'Escape' && !SCREEN && !PANEL && !(P.prep || P.held) && ((typeof HSU !== 'undefined' && HSU.on) || (typeof DEC !== 'undefined' && DEC.on))) return;   // the surveyor's rod, a house plan and the decorating bar say "Cancel (Esc)": theirs too, registered after this (src/housing-ui.js, src/decorate-ui.js)
  if (ONW.combat && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); if (SCREEN && !(P.prep || P.held || P.meditating)) closeScreen(); else if (!owCancel()) P.sel = null; return; }   // the world map closes on Escape (and B on a controller) as offline
  if (!OW_KEYS.has(e.key) && !kbMoveDir(e) && !kbSprintHit(e)) e.stopImmediatePropagation(); }, true);   // online, only walking and the bound keys are live: other keys are held back here, before the offline handlers see them
document.addEventListener('click', e => {
  if (!ONW) return; if (owBarShut(e.target.closest('#owbar button'))) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  const ow = e.target.closest('[data-ow]'); if (ow) { e.preventDefault(); e.stopImmediatePropagation(); if (ow.dataset.ow === 'leave') owLeave(); else if (ow.dataset.ow === 'keep') guestKeepOpen(); else if (ow.dataset.ow === 'opts') { try { uiOpen('menu'); } catch (x) { console.error(x); } } else if (ow.dataset.ow === 'spells') { try { openPanel('spells'); } catch (x) { console.error(x); } } else if (ow.dataset.ow === 'res-shrine') owSend('resurrect', { at: 'shrine' }); else if (ow.dataset.ow === 'res-bound') owSend('resurrect', { at: 'bound' }); else if (ow.dataset.ow === 'report') lawReport(); return; }   // the PvP law: report a murderer
  const fb = e.target.closest('[data-a]'); if (fb && fb.dataset.a === 'atk' && ONW.combat) { e.preventDefault(); e.stopImmediatePropagation(); if (!armMash()) owToggleArm(); return; }
  if (fb && fb.dataset.a === 'war' && ONW.combat) { e.preventDefault(); e.stopImmediatePropagation(); owToggleWar(); return; }
  if (fb && ONW.items && OW_ITEM_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owItemAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }
  if (fb && fb.dataset.a === 'tact') { e.preventDefault(); e.stopImmediatePropagation(); try { phoneTact(t => t.keeper || t.stall ? OW_COUNTER_REACH : 2.5, owTargetAction); } catch (x) { console.error(x); } refreshHud(); return; }   // QA-19: the target card's button acts on that target only
  if (fb && (fb.dataset.a === 'interact' || fb.dataset.a === 'survey')) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'survey') owInteract(true); else owInteractNear(); } catch (x) { console.error(x); } return; }   // MP-05-04: the target panel's Gather / Open / Talk and Survey
  if (fb && ONW.craft && (fb.dataset.a === 'cmake' || fb.dataset.a === 'repair' || (fb.dataset.a === 'abil' && (fb.dataset.id === 'draw' || fb.dataset.id === 'scribe')))) { e.preventDefault(); e.stopImmediatePropagation(); try { owCraftAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // MP-05-05
  if (fb && ONW.items && fb.dataset.a === 'abil' && fb.dataset.id === 'bandother') { e.preventDefault(); e.stopImmediatePropagation(); try { owBandOther(); } catch (x) { console.error(x); } return; }   // the Abilities page's Use, as the slot and the key (owRunEntry)
  if (fb && ONW.pets && (fb.dataset.a === 'petcmd' || (fb.dataset.a === 'abil' && fb.dataset.id === 'tame'))) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'abil') owTame(); else owPetCmd(fb.dataset.c); } catch (x) { console.error(x); } return; }   // MP-05-07
  if (fb && ONW.pets && OW_PACK_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owPackAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // UOR-5b: a pack animal's pack
  if (fb && ONW.pets && fb.dataset.a === 'abil' && OW_PET_CARE.has(fb.dataset.id)) { e.preventDefault(); e.stopImmediatePropagation(); try { owPetCare(fb.dataset.id); } catch (x) { console.error(x); } return; }   // MP-05-07b
  if (fb && ONW.stealth && ((fb.dataset.a === 'abil' && OW_HIDE_ABIL[fb.dataset.id]) || (fb.dataset.a === 'skuse' && OW_HIDE_SKILL[fb.dataset.k]))) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'skuse') closePanel(); owHide(fb.dataset.a === 'abil' ? OW_HIDE_ABIL[fb.dataset.id] : OW_HIDE_SKILL[fb.dataset.k]); } catch (x) { console.error(x); } return; }   // MP-05-08a: Hiding and Stealth
  if (fb && ONW.track && ((fb.dataset.a === 'abil' && fb.dataset.id === 'track') || (fb.dataset.a === 'skuse' && fb.dataset.k === 'tracking') || fb.dataset.a === 'trackk' || fb.dataset.a === 'trackf')) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'trackk') owSend('track', { op: 'look', kind: fb.dataset.k }); else if (fb.dataset.a === 'trackf') owTrackFollow(fb.dataset.i); else owTrackOpen(); } catch (x) { console.error(x); } return; }   // UOR-1e: Tracking
  if (fb && ONW.locks && ONW.items && fb.dataset.a === 'skitem' && OW_LOCK_K[fb.dataset.k]) { e.preventDefault(); e.stopImmediatePropagation(); try { owLockItem(fb.dataset.k, fb.dataset.u); } catch (x) { console.error(x); } return; }   // UOR-1e: lockboxes and practice boxes
  if (fb && ONW.lore && ((fb.dataset.a === 'abil' && OW_LORE_ABIL.has(fb.dataset.id)) || (fb.dataset.a === 'skuse' && OW_LORE_ABIL.has(SKILL_ABIL[fb.dataset.k])))) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'skuse') closePanel(); owLore(fb.dataset.a === 'abil' ? fb.dataset.id : SKILL_ABIL[fb.dataset.k]); } catch (x) { console.error(x); } return; }   // MP-05-08d
  if (fb && ONW.lore && ONW.items && ((fb.dataset.a === 'skitem' && (fb.dataset.k === 'armslore' || fb.dataset.k === 'taste')) || fb.dataset.a === 'appraise')) { e.preventDefault(); e.stopImmediatePropagation(); try { owLoreItem(fb.dataset.a === 'appraise' ? 'appraise' : fb.dataset.k, fb.dataset.u); } catch (x) { console.error(x); } return; }   // MP-05-08d: the bag's Arms Lore, Taste and Identify
  if (fb && ONW.bard && ((fb.dataset.a === 'abil' && OW_BARD_ABIL[fb.dataset.id]) || (fb.dataset.a === 'skuse' && OW_BARD_SKILL[fb.dataset.k]))) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'skuse') closePanel(); owBard(fb.dataset.a === 'abil' ? OW_BARD_ABIL[fb.dataset.id] : OW_BARD_SKILL[fb.dataset.k]); } catch (x) { console.error(x); } return; }   // MP-05-08c: the bard's songs
  if (fb && ONW.theft && ((fb.dataset.a === 'abil' && OW_THIEF_ABIL[fb.dataset.id]) || (fb.dataset.a === 'skuse' && OW_THIEF_SKILL[fb.dataset.k]) || fb.dataset.a === 'stealit')) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'skuse') closePanel(); if (fb.dataset.a === 'stealit') owStealIt(+fb.dataset.u); else owThief(fb.dataset.a === 'abil' ? OW_THIEF_ABIL[fb.dataset.id] : OW_THIEF_SKILL[fb.dataset.k]); } catch (x) { console.error(x); } return; }   // MP-05-08b: Snooping and Stealing
  if (fb && fb.dataset.a === 'skuse' && SKILL_ABIL[fb.dataset.k]) { e.preventDefault(); e.stopImmediatePropagation(); try { closePanel(); owRunEntry({ k: 'act', id: SKILL_ABIL[fb.dataset.k] }); } catch (x) { console.error(x); } return; }   // every other Use in the Skills window runs what the same action on the bar runs
  if (fb && ONW.chests && fb.dataset.a === 'abil' && OW_DEVICE_ABIL.has(fb.dataset.id)) { e.preventDefault(); e.stopImmediatePropagation(); try { owDeviceAbil(fb.dataset.id); } catch (x) { console.error(x); } return; }   // MP-05-09c
  if (fb && ONW.craft && OW_CRAFT_UI.has(fb.dataset.a)) return;   // the crafting panel's own tabs and choices: drawing only (this line was lost in a merge, and no recipe could be opened online)
  if (fb && ONW.voyages && (fb.dataset.a === 'mgto' || fb.dataset.a === 'mgcancel')) return;   // the public moongate's picker: annGateTo hands the trip to owMoongate
  if (fb && ONW.chests && ((fb.dataset.a === 'abil' && fb.dataset.id === 'dig') || (fb.dataset.a === 'skitem' && fb.dataset.k === 'decode'))) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'abil') owDig(); else owDecode(fb.dataset.u); } catch (x) { console.error(x); } return; }   // MP-05-09f: treasure maps
  if (fb && ONW.gather && (fb.dataset.a === 'skin' || (fb.dataset.a === 'abil' && fb.dataset.id === 'camp'))) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'skin') owCarve(); else owCamp(); } catch (x) { console.error(x); } return; }   // MP-05-04b / MP-05-05b
  if (fb && ONW.items && fb.dataset.a === 'abil' && fb.dataset.id === 'poison') return;   // MP-05-02c: the Poisoning panel draws (the game's own handler opens it)
  if (fb && ONW.items && fb.dataset.a === 'poisonapply') { e.preventDefault(); e.stopImmediatePropagation(); try { owPoisonApply(fb.dataset); } catch (x) { console.error(x); } return; }
  if (fb && ONW.trading && (OW_TRADE_ACTS.has(fb.dataset.a) || (fb.dataset.a === 'close' && PANEL === 'trade' && ONW.trade))) { e.preventDefault(); e.stopImmediatePropagation(); try { owTradeAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // MP-06-02: the trade window (its × cancels the trade)
  if (fb && ONW.economy && fb.dataset.a === 'gqkeep') { e.preventDefault(); e.stopImmediatePropagation(); if (gqKeepSure(fb.dataset.q)) owAutoQuest('keep', fb.dataset.q); return; }   // the king's letter kept: no counter
  if (fb && ONW.economy && OW_COUNTER_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owCounterAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }
  if (fb && ONW.items && OW_UI.has(fb.dataset.a)) return;   // drawing only: the game's own handler runs
  if (fb && ONW.magic && fb.dataset.a === 'mgate') { e.preventDefault(); e.stopImmediatePropagation(); try { owStepGate(); } catch (x) { console.error(x); } return; }   // MP-05-06b: Rune Gate's 'Step through'
  if (fb && ONW.items && fb.dataset.a === 'mtome') return;   // UOR-1b: opening a rune tome draws (the game's own handler)
  if (fb && ONW.items && OW_KEG_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owKegAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // CRAFT-09
  if (fb && ONW.items && OW_DYEBOOK_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owDyeBookAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // UOR-1c / UOR-9b
  if (fb && ONW.items && OW_TOME_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owTomeAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // UOR-1b
  if (fb && ONW.magic && (fb.dataset.a === 'mrune' || fb.dataset.a === 'mmarkok')) { e.preventDefault(); e.stopImmediatePropagation(); try { owRuneAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // MP-05-06b: a rune for Mark Rune / Rune Recall
  if (fb && ONW.magic && fb.dataset.a === 'mform') { e.preventDefault(); e.stopImmediatePropagation(); if (P.held && OW_FORM(fb.dataset.f)) owSend('cast', { op: 'release', nid: ONW.nid, form: fb.dataset.f }); closePanel(); return; }   // MP-05-06b: Borrowed Form's shape
  if (fb && ONW.magic && ((fb.dataset.a === 'abil' && fb.dataset.id === 'meditate') || (fb.dataset.a === 'skuse' && fb.dataset.k === 'meditation'))) { e.preventDefault(); e.stopImmediatePropagation(); try { if (fb.dataset.a === 'skuse') closePanel(); owMeditate(); } catch (x) { console.error(x); } return; }   // MP-05-06b: active meditation
  if (fb && ONW.magic && ONW.items && fb.dataset.a === 'mlearn') { e.preventDefault(); e.stopImmediatePropagation(); try { owLearn(fb.dataset.s); } catch (x) { console.error(x); } return; }   // MP-05-06b: a scroll into the book
  if (fb && ONW.magic && OW_MAGIC_ACTS.has(fb.dataset.a)) return;   // MP-05-06: the book's tabs and details draw; Cast, Read and Cancel reach the server through castSlot / cancelCast
  if (fb && ONW.bannerOn && OW_BANNER_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owBannerAct(fb.dataset.a, fb); } catch (x) { console.error(x); } return; }   // BW-02: the banner stone
  if (fb && ONW.counter && OW_HERALD_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owHeraldAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // SBX-7: the town crier's advert
  if (fb && ONW.boardOn && OW_BOARD_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owBoardAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // UOR-9b / UOR-1d
  if (fb && ONW.guildOn && OW_GUILD_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owGuildAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // MP-08c
  if (fb && ONW.partyOn && OW_PARTY_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owPartyAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // MP-08b
  if (fb && OW_HELP_ACTS.has(fb.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); try { owHelpAct(fb.dataset.a, fb.dataset); } catch (x) { console.error(x); } return; }   // MP-08d: the help menu
  if (fb && fb.dataset.a === 'ignore') { e.preventDefault(); e.stopImmediatePropagation(); try { owIgnore(fb.dataset); } catch (x) { console.error(x); } return; }   // MP-08a
  if (fb && OW_OPTIONS.has(fb.dataset.a) && PANEL === 'menu') return;   // a setting on this device: the game's own handler runs
  if (fb && fb.dataset.a === 'desel' && ONW.combat) { e.preventDefault(); e.stopImmediatePropagation(); if (P.armed) { P.calmOn = owArmedOn(); owSend('target', { nid: null }); } P.sel = null; P.armed = false; refreshHud(); return; }
  if (fb && fb.dataset.a === 'ghostret' && ONW.combat) { e.preventDefault(); e.stopImmediatePropagation(); owSend('resurrect', { at: 'bound' }); return; }   // the game's ghost panel: the server decides
  if (fb && OW_HOUSE_ACTS.has(fb.dataset.a)) return;
  if (fb && fb.dataset.a === 'cancel') { e.preventDefault(); e.stopImmediatePropagation(); owCancel(); refreshHud(); return; }   // the Cancel button beside Attack
  if (fb && OW_PAGE_ACTS.has(fb.dataset.a)) return;   // playtest 2026-12-12: the game's own handler runs (see OW_PAGE_ACTS)   // MP-08h: the deed, the rod and the house sign (src/housing-ui.js) talk to the server themselves (playtest 2026-12-11: they were held here)
  const b = e.target.closest('[data-a]'); if (b && !OW_ACTIONS.has(b.dataset.a)) { e.preventDefault(); e.stopImmediatePropagation(); if (GT - (ONW.heldMsg || -99) > 3) { ONW.heldMsg = GT; log(ONW.economy ? 'Not available online yet: walking, fighting, items, banks, shops and lessons are live on the server.' : ONW.combat ? 'Not available online yet: walking and fighting are live on the server.' : 'Not available online yet: only walking is live on the server.', '#ffb070'); } }
}, true);

const ONLINE = { only: () => ON_ONLY, hosted: onHosted, probeMode: onProbeMode, worldSource: onWorldSource, fixtures: { list: owFxList, set: owFixtures, msg: owFixtureMsg, seen: owFixtureSeen }, tap: owTap, useDoor: owUseDoor, interact: owInteract, gather: owGather, craft: owCraft, craftAct: owCraftAct, arm: owToggleArm, itemAct: owItemAct, openRemains: owOpenRemains, touchRemains: owTouchRemains, openCounter: owOpenCounter, counterAct: owCounterAct, open: onOpen, html: onHtml, click: onClick, submit: onSubmit, bootFromUrl: onBootFromUrl, create: onCreateFromWizard, leaveWizard: onLeaveWizard, paintLobby: onLobbyPaint, drawPortraits: onDrawPortraits,
  realm: id => { ON.realm = id; onLoadRoster(); }, get state() { return ON; }, get world() { return ONW; }, get player() { return ONW ? P : null; } };
window.__ONLINE = ONLINE;   // test hook (the browser flow suite); not a security boundary — the server checks everything
