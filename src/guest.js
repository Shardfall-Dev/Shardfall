/* ---------- playing before signing up (server/src/auth/guests.ts, docs/server/GUESTS.md) ----------
   On the realm's own title a stranger ticks one box and presses one button: a guest account, a ready-made swordsman and the world.
   The character is kept for 7 days; "Keep" asks for an e-mail and a password, on the characters screen or over the running game,
   and the same character stays. Said once on arrival, on the characters screen, and by a quiet button in the online bar. */
const GUEST = { open: false, name: '', ok: false, err: '', busy: '', asked: false, lost: '' };
const guestNow = () => ON.session && ON.session.account && ON.session.account.guest || null;
/* what an e-mail does, said truly: in the beta every character goes before launch */
const guestStays = () => onBetaOn() ? 'it stays like every other player\'s, with everything on it, until the wipe before launch' : 'it is yours for good, with everything on it';
/* the beta's thank-you goes to confirmed addresses only (docs/server/BETA_KEEPSAKE.md) */
const guestReward = () => onBetaOn() ? ' At launch, players with a confirmed email also keep their names and get a beta cape and a title; guests do not.' : '';
const guestDay = until => new Date(until).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/* a name to start with; the server has the last word on whether it is free */
const GUEST_NAMES = [['Al', 'Bran', 'Cor', 'Dar', 'El', 'Fen', 'Gar', 'Hal', 'Is', 'Jor', 'Kel', 'Lor', 'Mar', 'Ned', 'Per', 'Ros', 'Sel', 'Tam', 'Ul', 'Vor', 'Wen', 'Yor'],
  ['', 'a', 'e', 'i', 'o', 'an', 'en', 'or', 'il'], ['ric', 'wyn', 'dor', 'mar', 'beth', 'lin', 'ven', 'thas', 'ner', 'ra', 'mund', 'len', 'ston', 'wick']];
const guestName = () => GUEST_NAMES.map(l => l[Math.floor(Math.random() * l.length)]).join('');

/* the title asks once whether guests may come in and who this browser is; until the answer is there (or when guests may not) it looks as
   it always did. No answer is said, with a way to ask again: the title without its guest start looked like another game (2026-12-28) */
async function guestAsk(again) {
  if (GUEST.asked && !again || !onHosted()) return; GUEST.asked = true; GUEST.lost = ''; if (again) { GUEST.busy = 'Asking…'; ccRender(); }
  try { [ON.cfg] = await Promise.all([onApi('GET', '/api/config'), onRefreshSession()]); if (ON.unsure) throw ON.unsure; }
  catch (e) { GUEST.lost = e.status ? onEsc(e.message) : `The server's answer did not arrive, so not everything can be shown here. If it stays like this, ${onLostHint()}`; }
  GUEST.busy = ''; GUEST.open = !GUEST.lost && !!(ON.cfg.guest && ON.cfg.guest.open) && !ON.session;
  if (CCD.screen !== 'home') return; if (GUEST.open) GUEST.name = GUEST.name || guestName(); if (GUEST.open || GUEST.lost || again || ON.session) ccRender();
}
/* above the Play button when there is no guest start: why */
function guestWhyHtml() {
  if (GUEST.open) return ''; if (GUEST.busy) return `<p class="ccnote" role="status">${GUEST.busy}</p>`;
  if (GUEST.lost) return `<p class="warn" role="alert">${GUEST.lost}</p><div class="ccmenu">${ccBtn('gu-again', 'Try again', {}, '')}</div>`;
  return ON.session ? `<p class="ccnote">You are signed in${guestNow() ? ' as a guest' : ''}. Press Play to go to your characters.</p>` : '';
}
function guestHomeHtml() {
  if (!GUEST.open) return ''; const dis = GUEST.busy ? ' disabled' : '';
  return `<form class="gstart" data-f="guest" novalidate>
    <div class="ccfield"><label class="cclab" for="gu-name">Your name in the world</label><span class="onpw"><input id="gu-name" type="text" ${ON_KB_NAME} autocomplete="off" maxlength="20" value="${onEsc(GUEST.name)}"><button type="button" class="ccb sm" data-c="gu-name" aria-label="Another name">Another</button></span></div>
    <label class="ccchk"><input type="checkbox" id="gu-ok"${GUEST.ok ? ' checked' : ''}> <span>I am <b>16 or older</b>${onBetaOn() ? ', and I understand this is a test: <b>all characters are wiped before launch</b>' : ''}.</span></label>
    ${onCaptchaHtml('guest')}${GUEST.err ? `<p class="onerr" role="alert">${onEsc(GUEST.err)}</p>` : ''}
    <div class="ccmenu"><button class="ccb pri big" type="submit"${dis}>${GUEST.busy || 'Play now'}</button></div>
    <p class="ccnote">No email needed. You play as a guest: your character is kept for ${ON.cfg.guest.days} days. Add an email in that time and it stays.${guestReward()} <a href="https://anniabreen.com/privacy.html" target="_blank" rel="noopener noreferrer">Privacy notice</a></p>
    <button type="button" class="gown" data-c="gu-own"${dis}>Choose my own look and skills first</button></form>`;
}
function guestRead() { const n = document.getElementById('gu-name'), k = document.getElementById('gu-ok'); if (n) GUEST.name = n.value.trim(); if (k) GUEST.ok = k.checked; }
function guestFail(msg, at) {
  GUEST.err = msg; GUEST.busy = ''; if (CCD.screen !== 'home') return; ccRender(); onCaptchaMount();
  const el = document.getElementById(at || 'gu-name'); if (el) { if (at) el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }); }
}
/* own: the creator first, instead of the ready-made swordsman */
async function guestStart(own) {
  if (GUEST.busy) return; guestRead(); const typed = GUEST.name && GUEST.name !== GUEST.given; GUEST.err = '';
  const bad = own ? '' : CR.checkName(GUEST.name); if (bad) return guestFail(bad, 'gu-name');
  if (!GUEST.ok) return guestFail('Tick the box to go on: guests must be 16 or older too.', 'gu-ok');
  let body; try { body = ON.session ? null : onCaptchaBody(Object.assign({ accept: true }, sfFrom(), window.SF_STEPS && window.SF_STEPS.ad ? { ad: window.SF_STEPS.ad } : {})); } catch (e) { return guestFail(e.message); }
  GUEST.busy = 'Opening the gates…'; ccRender(); sfStep('play');
  try {
    if (body) { await onApi('POST', '/api/auth/guest', body); await onRefreshSession(); if (ON.unsure) throw ON.unsure; if (!ON.session) throw { message: 'Your browser did not keep the sign-in. Allow cookies for this page and try again.' }; }
    ON.realms = (await onApi('GET', '/api/realms')).realms; if (!ON.realms.some(x => x.id === ON.realm) && ON.realms[0]) ON.realm = ON.realms[0].id;
    ON.roster = await onApi('GET', `/api/realms/${encodeURIComponent(ON.realm)}/characters`);
    if (own) { const n = GUEST.name; guestGone(); onNewCharacter(); CCD.name = CR.checkName(n) ? '' : n; ccRender('#ccn'); return; }
    CCD.look = CR.defaultLook(Math.random() < .5 ? 'male' : 'female'); CCD.town = 'abeerdoom'; ccSetTemplate('swordsman');
    for (let i = 0; ; i++) {
      CCD.name = GUEST.name;
      try { const r = await onApi('POST', `/api/realms/${encodeURIComponent(ON.realm)}/characters`, ccPayload()); guestGone(); CCD.screen = 'online'; await onLoadRoster(); if (ON.view === 'roster') onPlay(r.character.id); return; }
      catch (e) { if (!/^name_(taken|kept)$/.test(e.code || '') || typed || i > 4) throw e; GUEST.name = GUEST.given = guestName(); }   // a suggested name that is taken: the next one
    }
  } catch (e) {
    if (e.code === 'no_free_slot') { guestGone(); return onOpen(); }
    guestFail(/^(guest_|beta_full)/.test(e.code || '') || e.message ? e.message : 'Something went wrong. Try again.', /^name_(taken|kept)$/.test(e.code || '') ? 'gu-name' : '');
  }
}
function guestGone() { GUEST.open = false; GUEST.busy = ''; GUEST.err = ''; CCD.name = ''; }
function guestAnother() { guestRead(); GUEST.name = GUEST.given = guestName(); const el = document.getElementById('gu-name'); if (el) el.value = GUEST.name; }

/* ---- keeping the character ---- */
const guestKeepLine = g => `Your character is kept until <b>${onEsc(guestDay(g.until))}</b>. Add your email and ${guestStays()}.${guestReward()}`;
const guestBannerHtml = () => { const g = guestNow(); return g ? `<div class="gkeep" role="note"><p>You are playing as a guest. ${guestKeepLine(g)}</p>${ccBtn('on-keep', 'Keep my character', {}, 'pri')}</div>` : ''; };
function guestKeepHtml() {   // in place of the sign-up form
  return onFrame('Keep your character', `<p>${guestKeepLine(guestNow())}</p><form class="onform" data-f="register" novalidate>${onField('on-email', 'Email', 'email', 'autocomplete="email" inputmode="email" required maxlength="254"')}${onNewPwField('on-pw', 'Choose a password')}
    ${onCaptchaHtml('register')}<div class="ccmenu"><button class="ccb pri big" type="submit"${ON.busy ? ' disabled' : ''}>Keep my character</button></div>
    <p class="ccnote">What we keep about you: <a href="https://anniabreen.com/privacy.html" target="_blank" rel="noopener noreferrer">privacy notice</a>.</p></form>
    ${onProvidersHtml()}<div class="onlinks">${ccBtn('on-roster', 'Back to my character', {}, 'sm')}${ccBtn('on-view', 'I already have an account', { v: 'signin' }, 'sm')}</div>`);
}
const guestSigninNote = () => guestNow() ? '<p class="warn">You are a guest now. If you sign in to an account you already have, this guest character stays behind and is deleted when its days are over.</p>' : '';
function guestAccountHtml(A) {
  return `${guestBannerHtml()}<div class="ccsec"><div class="cchd"><span>Your data</span></div><div class="ccrow"><a class="ccb sm" href="/api/account/export" download>Download my data</a></div></div>
    <div class="ccsec ondanger"><div class="cchd"><span>Delete this guest</span></div><p class="ccnote">Deletes your guest character and everything it owns, now and for good.</p>
    <form class="onform" data-f="delacct">${onField('on-delphrase', 'Type DELETE MY ACCOUNT', 'text', 'autocomplete="off" ' + ON_KB_NAME + ' maxlength="40"')}<button class="ccb sm" type="submit">Delete this guest</button></form></div>`;
}

/* over the running game: the same form, so that nobody has to leave the world for it */
function guestKeepOpen() {
  if (!guestNow() || document.getElementById('gkeepw')) return; const el = document.createElement('div'); el.id = 'gkeepw'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Keep your character');
  document.body.appendChild(el); guestKeepPaint(ON.reg ? 'sent' : 'form');
  el.addEventListener('submit', e => { e.preventDefault(); guestKeepSend(el); });
  el.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (e.target === el || b && b.dataset.g === 'close') return el.remove(); if (b && b.dataset.g === 'form') { ON.reg = null; guestKeepPaint('form'); } if (b && b.dataset.c === 'on-showpw') onShowPw(b.dataset); const s = e.target.closest('[data-c=on-showpw]'); if (s) onShowPw(s.dataset); });
}
function guestKeepPaint(view, err, typed) {
  const el = document.getElementById('gkeepw'); if (!el) return; const g = guestNow(), close = '<button type="button" class="ccb" data-g="close">Back to the game</button>';
  el.innerHTML = `<div class="owendbox">${view === 'sent' ? `<h2>Check your email</h2><p>We sent a link to <b>${onEsc(ON.reg.body.email)}</b>. Open it in this browser: your character is kept and your game here goes on.</p><p class="ccnote">No email? Check your spam folder. It comes from support@anniabreen.com.</p><div class="ccmenu">${close}<button type="button" class="ccb sm" data-g="form">Wrong address? Change it</button></div>`
    : `<h2>Keep your character</h2><p>${g ? guestKeepLine(g) : ''}</p><form novalidate>${err ? `<p class="onerr" role="alert">${onEsc(err)}</p>` : ''}${onField('on-email', 'Email', 'email', 'autocomplete="email" inputmode="email" maxlength="254"')}${onNewPwField('on-pw', 'Choose a password')}${onCaptchaHtml('register')}
      <div class="ccmenu"><button class="ccb pri big" type="submit">Keep my character</button>${close}</div></form>`}</div>`;
  if (typed) for (const [id, v] of typed) { const i = document.getElementById(id); if (i) i.value = v; } onCaptchaMount();
}
async function guestKeepSend(el) {
  if (GUEST.busy) return; const v = id => (document.getElementById(id) || {}).value || '', body = { email: v('on-email').trim(), password: v('on-pw') }, again = m => guestKeepPaint('form', m, [['on-email', body.email], ['on-pw', body.password]]);
  if (!onMailOk(body.email)) return again(ON_MAIL_ERR.message); if (body.password.length < 10) return again('The password needs at least 10 characters.');
  const fix = onMailFix(body.email); if (fix && ON.askedMail !== body.email) { ON.askedMail = body.email; return again(`Did you mean ${fix}? Correct it, or press the button again to keep it as typed.`); }
  GUEST.busy = 'sending'; const b = el.querySelector('[type=submit]'); if (b) b.disabled = true;
  try { await onApi('POST', '/api/auth/register', onCaptchaBody(Object.assign({}, body))); ON.reg = { body, beta: null }; guestKeepPaint('sent'); } catch (e) { again(e.message || 'Something went wrong. Try again.'); } finally { GUEST.busy = ''; }
}
/* on arrival, once a visit; and when the server says that the e-mail was confirmed */
function guestWelcome() { const g = guestNow(); if (g && !GUEST.told) { GUEST.told = true; log(`You are playing as a guest: this character is kept until ${guestDay(g.until)}. Press Keep in the bar to add your email and keep it.`, '#ffd27a', 'gm'); } }
async function guestKept(text) { log(text, '#a8e08a', 'gm'); ON.reg = null; const el = document.getElementById('gkeepw'); if (el) el.remove(); await onRefreshSession(); if (ONW) owBar(); }
