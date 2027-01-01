/* ---------------- Shop and service badges for the minimap and the world map (v0.87) ----------------
   Every shop or service building shows a small round badge saying what it is, as on a classic paper map.
   The art is drawn here with canvas paths (parchment disc, carved-wood rim, one ink glyph): nothing is generated or imported.
   A building's kind comes from its role id (the same ids the towns already use), so a town built later is covered when its
   role ids match a rule below; homes, castle back rooms and anything unlisted get no badge. */
const SHOP_KIND_RULES = [
  [/^(house|cottage|kit_cottage|warehouse)$|home|mausoleum|bunkhouse|foreman|ab_kitchens|ab_stores|ab_hold|ab_barracks/, null],
  [/bank|mint|exchange/, 'coin'],
  [/armou?r|_arms$/, 'shield'],
  [/smith|forge/, 'anvil'],
  [/tailor|clothier|needle/, 'needle'],
  [/ward|healer|mercy/, 'cross'],
  [/library|scribe/, 'book'],
  [/mage|spire|college|observatory/, 'star'],
  [/apothecary|reagent|mortar/, 'flask'],
  [/(^|_)inn$|tavern|kettle|vespar_hall/, 'mug'],
  [/music|lute|fiddle/, 'note'],
  [/stable|mews/, 'shoe'],
  [/harbour|shipwright|dock/, 'anchor'],
  [/fish/, 'fish'],
  [/customs|weigh/, 'scales'],
  [/bowyer|fletcher/, 'bow'],
  [/tanner/, 'hide'],
  [/butcher/, 'cleaver'],
  [/trainer|oath|rangers/, 'swords'],
  [/mynoc_guild/, 'pick'],
  [/guild|charter|council|petition|office|eastward|hall$/, 'banner'],
  [/provision|supply|milepost|tradehouse|chandl/, 'basket'],
  [/workshop|tinker|joinery|architect/, 'gear'],
  [/jewel/, 'gem'],
  [/temple|chapel/, 'flame'],
];
const SHOP_KIND_NAME = { coin: 'Bank', shield: 'Armourer', anvil: 'Smith', needle: 'Tailor', cross: 'Healer', book: 'Scribe or library', star: 'Mage', flask: 'Alchemist', mug: 'Inn', note: 'Music', shoe: 'Stable', anchor: 'Harbour', fish: 'Fishmonger', scales: 'Weighing and customs', bow: 'Bowyer', hide: 'Tannery', cleaver: 'Butcher', swords: 'Trainer', pick: 'Miners’ guild', banner: 'Hall or guild', basket: 'Provisioner', gear: 'Workshop', gem: 'Jeweller', flame: 'Temple' };
const _shopKindCache = new Map();
function shopKind(role) {
  if (!role) return null; if (_shopKindCache.has(role)) return _shopKindCache.get(role);
  let k = null; for (const [re, kind] of SHOP_KIND_RULES) if (re.test(role)) { k = kind; break; }
  _shopKindCache.set(role, k); return k;
}
/* glyphs are drawn in a -1..1 box; stroke width .17 */
const SHOP_GLYPH = {
  coin(g) { g.fillStyle = '#e0b030'; g.beginPath(); g.arc(0, 0, .78, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, .46, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0, -.28); g.lineTo(0, .28); g.stroke(); },
  shield(g) { g.fillStyle = '#9aa4b2'; g.beginPath(); g.moveTo(-.7, -.7); g.lineTo(.7, -.7); g.lineTo(.7, .1); g.quadraticCurveTo(.6, .6, 0, .9); g.quadraticCurveTo(-.6, .6, -.7, .1); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -.6); g.lineTo(0, .7); g.stroke(); },
  anvil(g) { g.fillStyle = '#6a7280'; g.beginPath(); g.moveTo(-.85, -.55); g.lineTo(.55, -.55); g.lineTo(.95, -.25); g.lineTo(.4, -.2); g.lineTo(.3, .15); g.lineTo(.6, .6); g.lineTo(-.6, .6); g.lineTo(-.3, .15); g.lineTo(-.4, -.2); g.lineTo(-.85, -.2); g.closePath(); g.fill(); g.stroke(); },
  needle(g) { g.beginPath(); g.moveTo(-.7, .75); g.lineTo(.55, -.6); g.stroke(); g.fillStyle = '#e8d6a8'; g.beginPath(); g.ellipse(.6, -.68, .09, .22, .8, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#b02a2a'; g.beginPath(); g.moveTo(-.7, .75); g.bezierCurveTo(-.9, .1, -.1, .5, -.2, -.1); g.bezierCurveTo(-.25, -.5, .3, -.1, .35, -.5); g.stroke(); },
  cross(g) { g.fillStyle = '#c03030'; g.beginPath(); g.moveTo(-.28, -.8); g.lineTo(.28, -.8); g.lineTo(.28, -.28); g.lineTo(.8, -.28); g.lineTo(.8, .28); g.lineTo(.28, .28); g.lineTo(.28, .8); g.lineTo(-.28, .8); g.lineTo(-.28, .28); g.lineTo(-.8, .28); g.lineTo(-.8, -.28); g.lineTo(-.28, -.28); g.closePath(); g.fill(); g.stroke(); },
  book(g) { g.fillStyle = '#7a4a2a'; g.beginPath(); g.moveTo(-.8, -.6); g.lineTo(0, -.45); g.lineTo(.8, -.6); g.lineTo(.8, .6); g.lineTo(0, .75); g.lineTo(-.8, .6); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -.45); g.lineTo(0, .75); g.stroke(); },
  star(g) { g.fillStyle = '#7a5ad8'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 ? .3 : .92; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); },
  flask(g) { g.fillStyle = '#3aa86a'; g.beginPath(); g.moveTo(-.2, -.85); g.lineTo(.2, -.85); g.lineTo(.2, -.3); g.lineTo(.75, .6); g.lineTo(-.75, .6); g.lineTo(-.2, -.3); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-.35, -.85); g.lineTo(.35, -.85); g.stroke(); },
  mug(g) { g.fillStyle = '#d8a030'; g.beginPath(); g.rect(-.6, -.45, .9, 1.2); g.fill(); g.stroke(); g.beginPath(); g.arc(.35, .05, .32, -1.4, 1.4); g.stroke(); g.fillStyle = '#f4eedc'; g.beginPath(); g.arc(-.4, -.5, .26, 0, 7); g.arc(-.05, -.6, .28, 0, 7); g.arc(.25, -.5, .22, 0, 7); g.fill(); },
  note(g) { g.fillStyle = '#2a1a0c'; g.beginPath(); g.ellipse(-.3, .55, .36, .26, -.4, 0, 7); g.fill(); g.beginPath(); g.moveTo(.02, .45); g.lineTo(.02, -.75); g.quadraticCurveTo(.2, -.35, .7, -.35); g.stroke(); },
  shoe(g) { g.strokeStyle = '#5a6068'; g.lineWidth = .3; g.beginPath(); g.moveTo(-.55, -.7); g.lineTo(-.55, -.05); g.arc(0, -.05, .55, Math.PI, 0, true); g.lineTo(.55, -.7); g.stroke(); g.fillStyle = '#2a1a0c'; for (const [a, b] of [[-.55, -.4], [.55, -.4], [-.4, .35], [.4, .35]]) { g.beginPath(); g.arc(a, b, .07, 0, 7); g.fill(); } },
  anchor(g) { g.strokeStyle = '#2a4a78'; g.beginPath(); g.arc(0, -.7, .14, 0, 7); g.moveTo(0, -.56); g.lineTo(0, .75); g.moveTo(-.4, -.25); g.lineTo(.4, -.25); g.moveTo(-.75, .1); g.quadraticCurveTo(-.55, .85, 0, .75); g.quadraticCurveTo(.55, .85, .75, .1); g.stroke(); },
  fish(g) { g.fillStyle = '#6aa8c8'; g.beginPath(); g.ellipse(-.1, 0, .6, .35, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(.45, 0); g.lineTo(.9, -.35); g.lineTo(.9, .35); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#2a1a0c'; g.beginPath(); g.arc(-.4, -.06, .06, 0, 7); g.fill(); },
  scales(g) { g.beginPath(); g.moveTo(0, -.8); g.lineTo(0, .7); g.moveTo(-.4, .7); g.lineTo(.4, .7); g.moveTo(-.75, -.5); g.lineTo(.75, -.5); g.stroke(); g.fillStyle = '#d0a838'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * .75, -.5); g.lineTo(s * .45, .05); g.lineTo(s * 1.05, .05); g.closePath(); g.fill(); g.stroke(); } },
  bow(g) { g.strokeStyle = '#7a4a22'; g.lineWidth = .24; g.beginPath(); g.arc(-.3, 0, .85, -1.1, 1.1); g.stroke(); g.strokeStyle = '#2a1a0c'; g.lineWidth = .1; const x = -.3 + Math.cos(1.1) * .85, y = Math.sin(1.1) * .85; g.beginPath(); g.moveTo(x, -y); g.lineTo(x, y); g.moveTo(-.55, 0); g.lineTo(.85, 0); g.stroke(); g.beginPath(); g.moveTo(.85, 0); g.lineTo(.55, -.18); g.lineTo(.55, .18); g.closePath(); g.fill(); },
  hide(g) { g.fillStyle = '#a86a3a'; g.beginPath(); g.moveTo(-.45, -.8); g.lineTo(.45, -.8); g.lineTo(.8, -.4); g.lineTo(.5, -.1); g.lineTo(.8, .5); g.lineTo(.4, .8); g.lineTo(0, .55); g.lineTo(-.4, .8); g.lineTo(-.8, .5); g.lineTo(-.5, -.1); g.lineTo(-.8, -.4); g.closePath(); g.fill(); g.stroke(); },
  cleaver(g) { g.fillStyle = '#b8c0c8'; g.beginPath(); g.moveTo(-.75, -.6); g.lineTo(.3, -.6); g.lineTo(.3, .2); g.lineTo(-.75, .2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#7a4a22'; g.beginPath(); g.rect(.3, -.2, .55, .22); g.fill(); g.stroke(); g.fillStyle = '#2a1a0c'; g.beginPath(); g.arc(-.55, -.3, .08, 0, 7); g.fill(); },
  swords(g) { g.strokeStyle = '#5a6068'; g.lineWidth = .2; g.beginPath(); g.moveTo(-.75, .75); g.lineTo(.6, -.6); g.moveTo(.75, .75); g.lineTo(-.6, -.6); g.stroke(); g.strokeStyle = '#7a4a22'; g.lineWidth = .16; g.beginPath(); g.moveTo(-.2, .35); g.lineTo(-.7, .1); g.moveTo(.2, .35); g.lineTo(.7, .1); g.stroke(); },
  pick(g) { g.strokeStyle = '#7a4a22'; g.lineWidth = .2; g.beginPath(); g.moveTo(-.55, .8); g.lineTo(.4, -.6); g.stroke(); g.strokeStyle = '#6a7280'; g.lineWidth = .24; g.beginPath(); g.moveTo(-.4, -.55); g.quadraticCurveTo(.2, -.95, .9, -.2); g.stroke(); },
  banner(g) { g.strokeStyle = '#4a2e16'; g.beginPath(); g.moveTo(-.55, -.85); g.lineTo(-.55, .85); g.stroke(); g.fillStyle = '#b83a3a'; g.beginPath(); g.moveTo(-.5, -.75); g.lineTo(.8, -.75); g.lineTo(.5, -.3); g.lineTo(.8, .15); g.lineTo(-.5, .15); g.closePath(); g.fill(); g.stroke(); },
  basket(g) { g.fillStyle = '#c8943a'; g.beginPath(); g.moveTo(-.8, -.1); g.lineTo(.8, -.1); g.lineTo(.6, .7); g.lineTo(-.6, .7); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.arc(0, -.1, .55, Math.PI, 0); g.stroke(); g.beginPath(); g.moveTo(-.3, 0); g.lineTo(-.22, .65); g.moveTo(.3, 0); g.lineTo(.22, .65); g.stroke(); },
  gear(g) { g.fillStyle = '#8a8f98'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = (i >> 1) % 2 ? .62 : .9; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, .25, 0, 7); g.stroke(); },
  gem(g) { g.fillStyle = '#3ac0d0'; g.beginPath(); g.moveTo(-.55, -.6); g.lineTo(.55, -.6); g.lineTo(.9, -.1); g.lineTo(0, .85); g.lineTo(-.9, -.1); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-.9, -.1); g.lineTo(.9, -.1); g.moveTo(-.3, -.6); g.lineTo(-.1, -.1); g.lineTo(0, .85); g.stroke(); },
  flame(g) { g.fillStyle = '#e8802a'; g.beginPath(); g.moveTo(0, -.95); g.quadraticCurveTo(.2, -.4, .6, -.1); g.quadraticCurveTo(.9, .6, 0, .85); g.quadraticCurveTo(-.9, .6, -.55, -.05); g.quadraticCurveTo(-.3, -.2, 0, -.95); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#ffd860'; g.beginPath(); g.arc(0, .45, .25, 0, 7); g.fill(); },
};
/* one badge: centre (x, y) in the context's current units, radius r */
function shopBadge(g, kind, x, y, r) {
  const gl = SHOP_GLYPH[kind]; if (!gl) return;
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(r * .08, r * .12, r * 1.05, 0, 7); g.fill();   // soft shadow
  g.fillStyle = '#4a2e16'; g.beginPath(); g.arc(0, 0, r * 1.05, 0, 7); g.fill();                        // carved-wood rim
  g.strokeStyle = '#c8a860'; g.lineWidth = Math.max(.6, r * .09); g.beginPath(); g.arc(0, 0, r * .9, 0, 7); g.stroke();
  g.fillStyle = '#ecdcb0'; g.beginPath(); g.arc(0, 0, r * .8, 0, 7); g.fill();                          // parchment face
  g.scale(r * .62, r * .62); g.lineWidth = .17; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#2a1a0c';
  gl(g); g.restore();
}
/* the full map: every badge in view; names show once zoomed in. X(x, y), Y(x, y) turn a world point into canvas pixels on the
   45° turned map (mapPt): both take both world coordinates (they were once given only one, so badges landed at NaN). */
function shopMapDraw(g, X, Y, s, DPR_, f) {
  dungeonMapDraw(g, X, Y, s, DPR_, f);
  if (s < 1.2) return; const r = Math.max(5, Math.min(11, 2.6 * s + 3)) * DPR_, cw = g.canvas.width, ch = g.canvas.height;
  g.save(); g.textAlign = 'center'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(0,0,0,.85)'; g.font = `${f * .66}px ${PXF}`;
  for (const B of KBUILD) { const k = shopKind(B.role); if (!k) continue; const x = X(B.cx, B.cy), y = Y(B.cx, B.cy); if (x < -r || y < -r || x > cw + r || y > ch + r) continue;
    shopBadge(g, k, x, y, r);
    if (s >= 4) { const n = B.n || SHOP_KIND_NAME[k]; g.fillStyle = '#f0e4c4'; g.strokeText(n, x, y + r * 1.9); g.fillText(n, x, y + r * 1.9); } }
  g.restore();
}
/* the round minimap: the context is already translated to the player and scaled by sc */
function shopMiniDraw(g, sc) {
  dungeonMiniDraw(g, sc);
  g.save(); g.scale(1 / sc, 1 / sc);
  for (const B of KBUILD) { const k = shopKind(B.role); if (!k) continue; const dx = B.cx - P.x, dy = B.cy - P.y; if (Math.abs(dx) > 41 || Math.abs(dy) > 41) continue; shopBadge(g, k, dx * sc, dy * sc, 7 * sc / 2.2 * 1.25); }   // a quarter bigger than before at the old scale, and in step with the canvas
  g.restore();
}
/* What a minimap badge is: the shop or dungeon under a point of the minimap (CSS pixels from its corner), or null. The minimap is
   turned 45° and scaled like drawMini, so the point is turned back first. A computer shows it on hover (owner, 2026-12-18:
   "minimap on pc should be much bigger so u can see what kind of shop is that"). */
function shopMiniAt(px, py) {
  const cv = document.getElementById('mini'); if (!cv || !P || !cv.clientWidth) return null;
  const s = cv.width, K = s / 180, sc = 2.2 * K, f = s / cv.clientWidth, x = px * f - s / 2, y = py * f - s / 2;
  if (Math.hypot(x, y) > s / 2) return null;
  const wx = (x + y) * Math.SQRT1_2 / sc + P.x, wy = (y - x) * Math.SQRT1_2 / sc + P.y, hit = 7 * 1.25 / 2.2;   // a badge's radius in tiles (shopMiniDraw)
  let best = null, bd = Infinity;
  for (const B of KBUILD) { const k = shopKind(B.role); if (!k) continue; const d = Math.hypot(B.cx - wx, B.cy - wy); if (d < bd) { bd = d; best = B.n || SHOP_KIND_NAME[k]; } }
  for (const d0 of dungeonList()) { const d = Math.hypot(d0.x - wx, d0.y - wy); if (d < bd) { bd = d; best = d0.n || 'Dungeon'; } }
  return bd <= hit ? best : null;
}
document.addEventListener('pointermove', ev => {
  if (ev.pointerType !== 'mouse') return; const cv = ev.target && ev.target.id === 'mini' ? ev.target : null; let tip = document.getElementById('minitip');
  const n = cv ? shopMiniAt(ev.offsetX, ev.offsetY) : null;
  if (!n) { if (tip) tip.hidden = true; return; }
  if (!tip) { tip = document.createElement('div'); tip.id = 'minitip'; document.body.appendChild(tip); }
  tip.textContent = n; tip.hidden = false; tip.style.left = Math.max(4, ev.clientX - 12 - tip.offsetWidth) + 'px'; tip.style.top = (ev.clientY + 14) + 'px';
}, { passive: true });
/* ---------------- Hanging shop signs (owner, 2026-12-18: "proper signs for each shop same for all cities", "signs should be bigger
   and when u mouse over/click on screen etc it should say what kind of shop is that") ----------------
   Every shop building (a KBUILD role with a shopKind) gets one painted sign (SHOPSIGN_ART, src/shopsign-art.js) on an iron bracket
   beside its door, in every town, so a smith looks the same in Mynoc and Moonglen. Placed after the towns are built and decorated;
   props only (no tiles, no collision, no dice), so nothing else moves. Hovering a sign with a mouse or tapping it names the shop. */
const SIGN = { W: 64, H: 108, ARM: 40, list: [], img: {} };   // board drawn 64 world px wide (a person is about 80 tall), its bracket 108 px up the wall
function signImg(k) { let im = SIGN.img[k]; if (!im && typeof SHOPSIGN_ART !== 'undefined' && SHOPSIGN_ART[k]) { im = SIGN.img[k] = SF_ART.img(SHOPSIGN_ART[k][0]); } return im && im.complete && im.naturalWidth ? im : null; }
function genShopSigns() {
  SIGN.list.length = 0;
  for (const B of KBUILD) {
    const k = shopKind(B.role), dr = B.door; if (!k || !dr || typeof SHOPSIGN_ART === 'undefined' || !SHOPSIGN_ART[k]) continue;
    const s = dr.side, ns = s === 'S' || s === 'N';   // beside the door: along the wall it is in, on the side away from the door leaf
    const x = ns ? dr.x + 1.45 : s === 'E' ? B.x + B.w + .14 : B.x - .1, y = ns ? (s === 'S' ? B.y + B.h + .14 : B.y - .1) : dr.y + 1.45;
    const front = s === 'S' || s === 'E', p = place('__lm', x, y, { d: front ? x + y + 1.1 : x + y - .2 });
    const [, aw, ah] = SHOPSIGN_ART[k], bw = SIGN.W, bh = Math.round(bw * ah / aw), dir = ns ? -1 : 1;   // the bracket sticks out of the wall: down-left on a south or north wall, down-right on an east or west one
    const X = SX(x, y), Y = SY(x, y) - SIGN.H, ax = X + dir * SIGN.ARM, ay = Y + SIGN.ARM / 2, cx = (X + ax) / 2;
    const S = { k, name: SHOP_KIND_NAME[k], B, x, y, X, Y, ax, ay, bx: Math.round(cx - bw / 2), by: Math.round((Y + ay) / 2 + 1), bw, bh };
    p.draw = drawShopSign; p.lm = 'shopsign'; p.sign = S; SIGN.list.push(S);
  }
}
function drawShopSign(g, p) {
  const S = p.sign, ga = g.globalAlpha; if (COVER.on && coversYou(S.bx, S.by, S.bw, S.bh + 14)) g.globalAlpha = ga * .45;   // over your head: see-through (game.js drawPiece)
  g.strokeStyle = '#2a2622'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(S.X, S.Y); g.lineTo(S.ax, S.ay); g.stroke();   // the iron arm
  g.lineWidth = 2; g.beginPath(); g.moveTo(S.X, S.Y + 12); g.lineTo(S.X + (S.ax - S.X) * .45, S.Y + (S.ay - S.Y) * .45); g.stroke();   // its strut
  g.fillStyle = '#2a2622'; g.fillRect(S.X - 2, S.Y - 3, 4, 17);   // wall plate
  const im = signImg(S.k);
  if (im) { const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true; g.drawImage(im, S.bx, S.by, S.bw, S.bh); g.imageSmoothingEnabled = sm; }
  else { g.fillStyle = '#5a3c22'; g.fillRect(S.bx + 4, S.by + 8, S.bw - 8, S.bh - 12); }   // the painting still decoding
  g.globalAlpha = ga;
}
/* the sign under a world-pixel point (screenToWorld's wx, wy), nearest the viewer first */
function signAtScreen(wx, wy) { let best = null; for (const S of SIGN.list) if (wx >= S.bx && wx <= S.bx + S.bw && wy >= S.by + 4 && wy <= S.by + S.bh && (!best || S.x + S.y > best.x + best.y)) best = S; return best; }
function signTip(S, cx, cy, ms) {
  let tip = document.getElementById('minitip'); if (!tip) { tip = document.createElement('div'); tip.id = 'minitip'; document.body.appendChild(tip); }
  clearTimeout(SIGN.t); if (!S) { tip.hidden = true; return; }
  tip.textContent = S.name; tip.hidden = false; tip.style.left = Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4, cx - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(4, cy) + 'px';
  if (ms) SIGN.t = setTimeout(() => { tip.hidden = true; }, ms);
}
/* a tap on a sign names the shop for a few seconds (game.js tapWorld, online.js owTap); true = the tap was used */
function signTap(w) { const S = signAtScreen(w.wx, w.wy); if (!S) return false; signTip(S, (S.bx + S.bw / 2 - CAM.x) / CAM.f, (S.by + S.bh - CAM.y) / CAM.f + 6, 2500); log('The sign: ' + S.name + '.'); return true; }
globalThis.__SIGNS = { SIGN, cam: () => CAM, art: typeof SHOPSIGN_ART !== 'undefined' ? SHOPSIGN_ART : {}, names: SHOP_KIND_NAME };   // tests
document.addEventListener('pointermove', ev => {
  if (ev.pointerType !== 'mouse' || ev.buttons || typeof CAM === 'undefined' || !ev.target || ev.target.id === 'mini') return;
  const onWorld = ev.target.tagName === 'CANVAS' && ev.target.id !== 'mini', S = onWorld && SIGN.list.length ? signAtScreen(ev.clientX * CAM.f + CAM.x, ev.clientY * CAM.f + CAM.y) : null;
  if (S) { SIGN.hover = S; signTip(S, ev.clientX, ev.clientY + 18); } else if (SIGN.hover) { SIGN.hover = null; signTip(null); }
}, { passive: true });
/* Dungeon mouths (FRONT.sites with k 'dungeon', from src/frontier.js): a stone disc with a dark cave arch and the dungeon's
   name, at every zoom on the world map and inside 41 tiles on the minimap. A mouth with no `open` flag is sealed and greyed;
   a dungeon that opens (its site gets open: true) lights up on its own. */
function dungeonBadge(g, x, y, r, sealed) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(r * .08, r * .12, r * 1.08, 0, 7); g.fill();
  g.fillStyle = sealed ? '#3a3a3e' : '#5a2418'; g.beginPath(); g.arc(0, 0, r * 1.08, 0, 7); g.fill();
  g.strokeStyle = sealed ? '#8a8a90' : '#e0a040'; g.lineWidth = Math.max(.7, r * .12); g.beginPath(); g.arc(0, 0, r * .92, 0, 7); g.stroke();
  g.fillStyle = sealed ? '#6a6a70' : '#a89c88'; g.beginPath(); g.arc(0, 0, r * .78, 0, 7); g.fill();            // rock face
  g.fillStyle = '#0c0a0c'; g.beginPath(); g.moveTo(-r * .42, r * .55); g.lineTo(-r * .42, -r * .05); g.arc(0, -r * .05, r * .42, Math.PI, 0); g.lineTo(r * .42, r * .55); g.closePath(); g.fill();   // the dark mouth
  if (sealed) { g.strokeStyle = '#d8d0c0'; g.lineWidth = Math.max(.7, r * .1); g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * .3, r * .4); g.lineTo(r * .3, -r * .2); g.moveTo(-r * .3, -r * .2); g.lineTo(r * .3, r * .4); g.stroke(); }
  else { g.fillStyle = '#ffb040'; g.beginPath(); g.arc(0, r * .2, r * .13, 0, 7); g.fill(); }
  g.restore();
}
/* every dungeon entrance to draw: the frontier mouths plus the playable Sunken Bell's surface stairs (both Ashfen entrances).
   Stairs another dungeon authored (s.dg, e.g. Hollowdeep's surface link) are left out: its frontier mouth already marks it. */
function dungeonList() {
  const L = []; if (typeof FRONT !== 'undefined') for (const d of FRONT.sites) if (d.k === 'dungeon') L.push({ x: d.x + .5, y: d.y, n: d.n, open: !!d.open });
  if (typeof STAIRS !== 'undefined') for (const s of STAIRS) if ((!s.dg || s.dg === 'bell') && !levelAt(Math.floor(s.x), Math.floor(s.y))) L.push({ x: s.x + .5, y: s.y + .5, n: 'Sunken Bell', open: true });
  return L;
}
function dungeonMapDraw(g, X, Y, s, DPR_, f) {
  const r = Math.max(7, Math.min(12, 2.2 * s + 6)) * DPR_;
  g.save(); g.textAlign = 'center'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.9)'; g.font = `bold ${f}px ${PXF}`;
  for (const d of dungeonList()) { const x = X(d.x, d.y), y = Y(d.x, d.y), sealed = !d.open; dungeonBadge(g, x, y, r, sealed);
    g.fillStyle = sealed ? '#b8b8c0' : '#ffd890'; const t = d.n + (sealed ? ' (sealed)' : ''); g.strokeText(t, x, y + r * 1.9); g.fillText(t, x, y + r * 1.9); }
  g.restore();
}
function dungeonMiniDraw(g, sc) {
  g.save(); g.scale(1 / sc, 1 / sc);
  for (const d of dungeonList()) { const dx = d.x - P.x, dy = d.y - P.y; if (Math.abs(dx) > 41 || Math.abs(dy) > 41) continue; dungeonBadge(g, dx * sc, dy * sc, 8 * sc / 2.2, !d.open); }
  g.restore();
}
