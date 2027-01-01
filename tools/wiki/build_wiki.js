#!/usr/bin/env node
// Builds the Shardfall player wiki: static HTML, no framework, no network at build time.
//   node tools/wiki/build_wiki.js [outDir]        default outDir: _site/wiki
// Data pages (skills, spells, weapons, armour, crafting, creatures, towns) are generated from the game's own tables
// (see tools/wiki/load.js), so they cannot drift from the build. Prose pages are written below.
// Rules: the realm is Anniabreen; no classic-UO names or art; nothing about Game Master internals.
'use strict';
const fs = require('fs'), path = require('path');
const { loadGame, ROOT } = require('./load.js');

const OUT = path.resolve(process.argv[2] || path.join(ROOT, '_site', 'wiki'));
const G = loadGame();
const { SF, EQ, MAGERY, SK, CR, MON } = G;

/* ---------------- helpers ---------------- */
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const tenth = v => (v / 10).toFixed(1);
const itemName = id => (SF.ITEMS[id] && SF.ITEMS[id].n) || cap(String(id).replace(/_/g, ' '));
const range = r => Array.isArray(r) ? (r[0] === r[1] ? r[0] : r[0] + '–' + r[1]) : r;
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const table = (head, rows, cls) => `<div class="tw"><table class="${cls || ''}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const soon = t => `<span class="soon">coming soon</span>${t ? ' ' + t : ''}`;
const filterBox = id => `<input class="filter" data-for="${id}" type="search" placeholder="Filter this table…" aria-label="Filter this table">`;

// Prose pages written in Markdown (S5-3): site/content/wiki/*.md, rendered with the site's own renderer. Front matter: title,
// nav (short label), description, rows (FEATURE_STATUS ids the page covers; read by the coverage report).
const mdr = require('../site/markdown.js');
const ANALYTICS = require('../site/analytics.js');
const MDDIR = path.join(ROOT, 'site', 'content', 'wiki');
const MDPAGES = fs.existsSync(MDDIR) ? fs.readdirSync(MDDIR).filter(f => f.endsWith('.md')).map(f => {
  const { fm, body } = mdr.parseFrontMatter(fs.readFileSync(path.join(MDDIR, f), 'utf8'));
  return { id: f.replace(/\.md$/, ''), fm, body };
}) : [];
const mdNav = id => (MDPAGES.find(p => p.id === id) || { fm: {} }).fm.nav;
const PAGES = [
  ['index', 'Home'], ['getting-started', 'Getting started'], ['quests', mdNav('quests')], ['controls', 'Controls'], ['combat', 'Combat'], ['law', mdNav('law')],
  ['factions', mdNav('factions')], ['skills', 'Skills'], ['magery', 'Magery'], ['weapons', 'Weapons'], ['armor', 'Armour & materials'],
  ['gathering', mdNav('gathering')], ['crafting', 'Crafting'], ['crafting-guide', mdNav('crafting-guide')], ['dyes-books', mdNav('dyes-books')], ['economy', mdNav('economy')], ['housing', 'Housing'], ['rare-finds', 'Rare finds'], ['bestiary', 'Bestiary'],
  ['taming', 'Taming'], ['world', 'Anniabreen'], ['faq', mdNav('faq')], ['coming-soon', 'Coming soon'],
].filter(([id, t]) => t);

// The wiki wears the site's shell (S5-3): the same masthead, contents, rail and footer, from site/src/partials, with the site's
// CSS, fonts and images linked from the site one level up (the wiki is the site's wiki/ folder since 2026-12-17).
const SITE = (process.argv.find(a => a.startsWith('--site=')) || '--site=../').slice(7);
const SITE_CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'content', 'site.json'), 'utf8'));   // the public address, one place
const ORIGIN = ((process.argv.find(a => a.startsWith('--origin=')) || '').slice(9) || SITE_CFG.origin).replace(/\/?$/, '/');
const LAUNCH_URL = ORIGIN + SITE_CFG.launch, WIKI_URL = ORIGIN + SITE_CFG.wiki;
const readP = n => fs.readFileSync(path.join(ROOT, 'site', 'src', 'partials', n + '.html'), 'utf8');
const NAV = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'content', 'nav.json'), 'utf8'));
const RELEASE = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'content', 'release.json'), 'utf8'));
const fill = (tpl, vars) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] === undefined ? '' : vars[k]);
// Links written for a page of the site (prefix + "wiki/x.html") become plain wiki-relative links here.
const toWiki = h => h.split(SITE + 'wiki/').join('');
const navItem = n => {
  const here = n.id === 'wiki', href = n.id === 'wiki' ? 'index.html' : SITE + n.href;
  const ic = n.icon === 'q' ? '<span class="qmark" aria-hidden="true">?</span>' : `<img src="${SITE}assets/img/${n.icon === 'mark' ? 'logo-mark.svg' : 'icon-' + n.icon + '.webp'}" alt="" width="26" height="26">`;
  return `<li><a href="${href}"${here ? ' aria-current="page"' : ''}>${ic}<span>${esc(n.label)}</span></a></li>`;
};
const stripLinks = ['news', 'world', 'guide', 'wiki'].map(id => { const n = NAV.find(x => x.id === id); return `<a href="${id === 'wiki' ? 'index.html' : SITE + n.href}">${esc(n.label.replace('The ', ''))}</a>`; }).join('');

function layout(id, title, body, desc) {
  const wikiNav = PAGES.map(([p, t]) => `<a href="${p === 'index' ? './' : p + '.html'}"${p === id ? ' aria-current="page"' : ''}>${esc(t)}</a>`).join('');
  const crumb = id === 'index' ? '' : `<nav class="crumbs" aria-label="Breadcrumb"><a href="${SITE}index.html">Home</a> › <a href="./">Wiki</a> › <span aria-current="page">${esc(title)}</span></nav>`;
  const off = RELEASE.offline && RELEASE.offline.href ? `<a class="btn offline" href="${SITE}${esc(RELEASE.offline.href)}">${esc(RELEASE.offline.label || 'Single-player test build')}</a><p class="small offline-note">${esc(RELEASE.offline.note || '')}</p>` : '';
  const playBtn = (RELEASE.gate === 'closed' && RELEASE.beta ? `<a class="btn beta" href="${esc(RELEASE.beta.url)}">Play now</a>` : RELEASE.gate === 'closed' ? `<span class="btn off" role="link" aria-disabled="true">Play online: ${esc(RELEASE.message)}</span>` : `<a class="btn" href="${esc(RELEASE.playUrl)}">Play now</a>`) + off;
  const beta = RELEASE.gate === 'closed' && RELEASE.beta ? RELEASE.beta.url : '';
  const vars = { prefix: SITE, version: 'v' + G.version, message: esc(beta ? 'Open beta: play now' : RELEASE.message), topplay: beta ? `<a class="top-play" href="${esc(beta)}">Play now</a>` : '', analytics_note: ANALYTICS.footNote(SITE_CFG) };
  const rail = fill(readP('rail'), Object.assign({}, vars, { play: playBtn, featured: '', dispatches: '' }));
  // SEO (2026-12-18): a page without a description of its own gets its first real paragraph, not a line that changes every build.
  const para = [...body.matchAll(/<p(?:\s[^>]*)?>(.*?)<\/p>/gs)].map(x => x[1].replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim()).find(t => t.length >= 70);
  const description = desc || (para ? `${title}: ${para}` : `${title}: a page of the Anniabreen Online player wiki, written from the game's own data.`).replace(/^(.{157}).{4,}$/s, (m, a) => a.replace(/\s\S*$/, '') + '…');
  const wikiUrl = WIKI_URL + (id === 'index' ? '' : id + '.html');
  const crumbs = [['Home', LAUNCH_URL], ['Wiki', WIKI_URL]].concat(id === 'index' ? [] : [[title, wikiUrl]]);
  const jsonld = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }).replace(/</g, '\\u003c')}</script>\n`;
  body = body.replace(/<h([23])>([^<]*)<\/h\1>/g, (m, l, t) => `<h${l} id="${slug(t.replace(/&amp;/g, ' '))}">${t}</h${l}>`);
  const main = `<div class="page wiki">${crumb}<h1>${esc(title)}</h1><nav class="wikinav" aria-label="Wiki pages">${wikiNav}</nav>\n${body}\n<p class="checked">Generated from game build v${esc(G.version)}. <a href="coming-soon.html">What is still in the works</a>.</p></div>`;
  const html = fill(readP('layout'), {
    prefix: SITE, title: esc(/Anniabreen Online Wiki/.test(title) ? title : title + ' · Anniabreen Online Wiki'), description: esc(description), canonical: WIKI_URL + (id === 'index' ? '' : id + '.html'),
    og_title: esc(title), og_type: 'website', og_image: LAUNCH_URL + 'assets/img/og-card.jpg', og_image_meta: '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="Anniabreen Online">\n', og_alt: 'Anniabreen Online', robots: '<meta name="robots" content="index,follow,max-image-preview:large">\n', jsonld, head_extra: ANALYTICS.headExtra(SITE_CFG), bodyclass: 'inner wikibody',
    strip: stripLinks, topplay: vars.topplay, nav: NAV.map(navItem).join(''), rail, footer: fill(readP('footer'), vars),
    masthead: `<div class="masthead slim" role="region" aria-label="Anniabreen Online"><a href="${SITE}index.html" class="mast-logo"><img src="${SITE}assets/img/logo-horizontal.svg" alt="Anniabreen Online" width="300" height="121"></a></div>`,
    main,
  });
  return toWiki(html).replace('</head>', `<link rel="stylesheet" href="wiki.css">\n</head>`).replace('</body>', '<script src="wiki.js" defer></script>\n</body>');
}
/* SBX-5: the town trade table, from the game's own shared/towntrade.js */
const TT = require('../../shared/towntrade.js');
const RAREHUES = require('../../shared/rarehues.js');   // owner 12-19: rare coats (docs/design/RARE_HUES.md)
function tradeTable() {
  const names = { abeerdoom: 'Abeerdoom', vespar: 'Vespar', mynoc: 'Mynoc', skara: 'Brackenwold', moonglen: 'Moonglen' };
  const word = f => f <= .85 ? 'plenty (cheap)' : f < 1 ? 'some (a little cheaper)' : f >= 1.15 ? 'wanted (dear, pays well)' : 'a little short';
  let h = '<div class="tw"><table><thead><tr><th>Town</th><th>Has plenty of</th><th>Wants</th></tr></thead><tbody>';
  for (const t of Object.keys(names)) { const P = TT.TOWNS[t] || {}, lo = Object.keys(P).filter(k => P[k] < 1).sort((a, b) => P[a] - P[b]), hi = Object.keys(P).filter(k => P[k] > 1).sort((a, b) => P[b] - P[a]);
    h += `<tr><td>${names[t]}</td><td>${lo.map(k => TT.KINDS[k] + ' <span class="note">' + word(P[k]) + '</span>').join('<br>') || '—'}</td><td>${hi.map(k => TT.KINDS[k] + ' <span class="note">' + word(P[k]) + '</span>').join('<br>') || '—'}</td></tr>`; }
  return h + '</tbody></table></div>';
}
/* trade goods (docs/design/TOWN_TRADE.md "Trade goods"): who sells each, what it weighs, who wants it */
function cargoTable() {
  const names = { abeerdoom: 'Abeerdoom', vespar: 'Vespar', mynoc: 'Mynoc', skara: 'Brackenwold', moonglen: 'Moonglen' };
  const word = w => w >= 1.55 ? 'pays very well' : w >= 1.4 ? 'pays well' : 'pays a little more';
  let h = '<div class="tw"><table><thead><tr><th>Good</th><th>Made in (keeper)</th><th>Weight</th><th>Wanted in</th></tr></thead><tbody>';
  for (const id of Object.keys(TT.CARGO)) { const c = TT.CARGO[id], d = SF.ITEMS[id]; if (!d) continue;
    const want = Object.keys(c.want).sort((a, b) => c.want[b] - c.want[a]).map(t => names[t] + ' <span class="note">' + word(c.want[t]) + '</span>').join('<br>');
    h += `<tr><td>${esc(d.n)}</td><td>${names[c.home]} (${esc(c.role)})</td><td>${d.kg} kg</td><td>${want}</td></tr>`; }
  return h + '</tbody></table></div>';
}
const pages = {};
const add = (id, title, body, desc) => { pages[id] = layout(id, title, body, desc); };

/* ---------------- index ---------------- */
add('index', 'Anniabreen Online Wiki', `
<p class="lead">Anniabreen Online is a sandbox adventure in the spirit of the classic isometric online worlds: no classes, no levels, only skills you raise by doing. It runs in your browser and on your phone, and its setting is the realm of <b>Anniabreen</b>.</p>
<div class="cards">
<a class="card" href="getting-started.html"><b>Getting started</b><span>Make a character, start in Abeerdoom, take your first steps.</span></a>
<a class="card" href="quests.html"><b>Quests</b><span>First errands, lessons, dungeon stories and the Winter Ledger.</span></a>
<a class="card" href="controls.html"><b>Controls</b><span>Keyboard on a computer, touch on a phone, a controller or Steam Deck.</span></a>
<a class="card" href="combat.html"><b>Combat</b><span>Hit chance, damage, armour, healing, spells in battle.</span></a>
<a class="card" href="skills.html"><b>Skills</b><span>All ${SF.SKILL_DEFS.length} skills, what they do and who trains them.</span></a>
<a class="card" href="magery.html"><b>Magery</b><span>${MAGERY.SPELLS.length} spells in eight circles, with reagents.</span></a>
<a class="card" href="weapons.html"><b>Weapons</b><span>Damage, speed and strength for every weapon.</span></a>
<a class="card" href="armor.html"><b>Armour &amp; materials</b><span>Cloth to dragon scale; metals, hides and woods.</span></a>
<a class="card" href="crafting.html"><b>Crafting</b><span>Every recipe, its skill and its materials.</span></a>
<a class="card" href="law.html"><b>The law</b><span>Blue, grey and red, guards, full loot, bounties, leaving the world.</span></a>
<a class="card" href="factions.html"><b>Guilds &amp; war</b><span>Parties, guilds, guild wars and the banner war.</span></a>
<a class="card" href="gathering.html"><b>Gathering</b><span>Mining, lumberjacking and fishing.</span></a>
<a class="card" href="economy.html"><b>Economy</b><span>Shops, price gaps, banks, work orders, trade, vendors.</span></a>
<a class="card" href="dyes-books.html"><b>Dyes &amp; books</b><span>Colour your cloth; write and sign a book.</span></a>
<a class="card" href="faq.html"><b>FAQ</b><span>Saves, phones, controllers, online play, gore.</span></a>
<a class="card" href="housing.html"><b>Housing</b><span>Houses, furniture, rares, rune libraries and hired vendors.</span></a>
<a class="card" href="bestiary.html"><b>Bestiary</b><span>${Object.keys(MON).length} creatures: strength, loot, taming.</span></a>
<a class="card" href="taming.html"><b>Taming</b><span>Befriend wild beasts and keep them loyal.</span></a>
<a class="card" href="world.html"><b>Anniabreen</b><span>Towns, townsfolk and services.</span></a>
<a class="card" href="coming-soon.html"><b>Coming soon</b><span>What is planned and not yet in the game.</span></a>
</div>
<p>The wiki only describes what is in the current game (version ${esc(G.version)}). Features that are planned but not yet in the game are marked <span class="soon">coming soon</span>.</p>`);

/* ---------------- getting started ---------------- */
const tpl = CR.TEMPLATES.filter(t => !t.advanced).map(t => [`<b>${esc(t.n)}</b>`, esc(t.d), t.k.map(k => esc(k[0]) + ' ' + k[1]).join(', '), t.s.join(' / '), esc((CR.TOWN[t.town] || {}).n || t.town)]);
add('getting-started', 'Getting started', `
<h2>Playing</h2>
<p>Open <a href="https://test.anniabreen.com/">test.anniabreen.com</a> and press <b>Play</b>: an email address and a password make your account, and you step into a shared world kept by a server, where players meet, trade and fight. It is a free, open beta (16+; characters are wiped before launch, and <a href="faq.html">those who play keep their names and get a cape and a title</a>). When the title shows <b>Play now</b>, you can play as a guest first: tick that you are 16 or older and press it, no email needed. A guest character is deleted after 7 days; press <b>Keep</b> in the game and add your email, and the same character stays with everything on it; the names, cape and title at launch need that confirmed email too. Until then a guest cannot own a house, a vendor or a contract, earn a bounty or swear to a side. To play alone, open <b>Other ways to play</b> under the button: that character is saved in your browser and cannot go online. On a phone, use Share → Add to Home Screen for an app icon. Keep the game open in one tab at a time.</p>
<p><b>Disguise kits</b>: every tailor sells a disguise kit (240 gold, five uses). A use gives you another name and face for 30 minutes (hair, beard and name change; your guild tag and banner badge are hidden), on and offline. Anyone may use one; a Greenhand, a criminal, a standard bearer or someone in a fight cannot. A disguise changes your face, not what you have done: your blue, grey or red still shows, guards still know a criminal, and murder counts and bounties stay yours. It slips when you attack a person or a guard strikes you, and ends at death or when you take it off. Stealing keeps it, so the one you rob learns only the borrowed name. Offline, townsfolk who saw your crime know you again only by the face they saw.</p>
<p><b>Help</b> (online, on the bottom bar and in Options): page a Game Master when you are stuck, someone is harassing you, or something is broken. Choose what it is about, add a few words and send it; you keep one page at a time and are told when a Game Master has it and when it is closed. To report a player, choose them, press ⋯ and <b>Report</b>: what was said near you in the last few minutes (only lines you saw) goes with the report. Stuck somewhere? <b>Help me to a town</b>: stand still for 30 seconds, out of combat and not a criminal, and you are taken to the nearest town (from a dungeon level, Abeerdoom), once every 6 hours.</p>
<h2>Making a character</h2>
<p>The creator has four steps: identity and look, starting profession, stats and skills, and a review. There are no classes. A profession is only a starting bundle of skills and stats; you can change it freely or build your own.</p>
<ul>
<li>You spread <b>${SK.CREATE.stats}</b> stat points over Strength, Dexterity and Intelligence (each ${SK.CREATE.statMin}–${SK.CREATE.statMax}).</li>
<li>You choose up to <b>${SK.CREATE.count}</b> starting skills and share <b>${SK.CREATE.skills}</b> points between them (up to ${SK.CREATE.skillMax} each).</li>
<li>Every other skill starts at 0 and rises as you use it.</li>
<li>Every new character begins in Abeerdoom, the capital, where the first lessons are.</li>
</ul>
<h3>Starting templates</h3>
${table(['Profession', 'Style', 'Skills', 'STR / DEX / INT'], tpl.map(r => r.slice(0, 4)))}
<h3>Towns you can visit</h3>
${table(['Town', 'About', 'Services'], CR.TOWNS.map(t => [`<b>${esc(t.n)}</b>`, esc(t.d), esc((t.services || []).join(', '))]))}
<h2>Banks and bank notes</h2>
<p>Every bank is one account: what you deposit in one town waits for you at all of them, and nothing in the bank is lost when you die. A stack in the bank comes out whole or in part: type how many and press Take, so a heap too heavy for your backpack can be carried out in loads. A banker also writes <b>bank notes</b>: a note for ${SF.goldText(SF.NOTE.MIN)} to ${SF.goldText(SF.NOTE.MAX)} gold, taken from your bank. A note weighs next to nothing, can be traded, carried or banked like any item, and any banker cashes it back into the bank of whoever brings it. Like gold, a note in your pack lies on your body if you fall. Merchants do not buy notes.</p>
<h2>Notice boards, contracts and bounties</h2>
<p>Every town's banker keeps a notice board ("Read the board"). Besides notices and travellers wanting an escort, it lists <b>contracts</b>. In the single-player game the townsfolk post three jobs a day on each board: two <b>hunts</b> (take one up, then slay the creatures it names; only kills after you take it up count, by your weapon, your spells or a pet beside you, not a friend's; claim the gold at the same board) and one <b>delivery</b> (bring the goods to that bank and hand them over). Online, players post their own: a delivery of any tradeable goods to any town's bank, a hunt, or a <b>bounty</b> on a murderer's head (only on a red who is in the realm when it is posted). The clerk holds the reward from the moment it is posted, with a ${Math.round(SF.CONTRACT.FEE_PCT * 100)} % fee (at least ${SF.CONTRACT.FEE_MIN} gold) that is never returned, and pays it only to whoever does the job: whoever hands over the goods, claims the hunt, or deals the killing blow to the red (never a character of the red's own account). Goods delivered, bounties earned and rewards of contracts that lapse after ${SF.CONTRACT.DAYS} days or are taken down wait at any bank: press Collect. A contract can be taken down until someone takes up its hunt.</p>
<h2>Your first hour</h2>
<ol>
<li>Rats run at you on Exchange Square, where you arrive. Press Attack (Space on a keyboard) and walk up to one: you strike by yourself. They cannot kill you, and three of them down pays 15 gold and a leather cap at once. Then the golden arrow leads to the king.</li>
<li>The king has a stolen letter to tell you about. If you like, Sergeant Hale at the barracks sends you after the thief outside the North Gate: a real fight, and the first body worth looting. What you do with the letter is up to you. See <a href=\"quests.html\">Quests and stories</a>.</li>
<li>Talk to the townsfolk (tap or click them). Trainers will teach basic skills for a little gold, up to ${tenth(SK.TRAIN_CAP)}: you choose how far each lesson goes and see the price before you pay.</li>
<li>Gather: mine ore, fell trees or fish, then smelt and craft. See <a href="crafting.html">Crafting</a>.</li>
<li>Fight the gentle wildlife near town first (rats, hares, deer). Around Abeerdoom the first couple of hundred paces outside the gates hold only such creatures and, off the roads, a few footpads: petty thieves who often carry a worn piece of leather armour worth taking, and a good first real fight for anyone who chose a weapon skill. Past them, in the outer fields, reed boars, cougars and more footpads are the next step up, and marsh hounds and bandits lurk further out still. Hares and deer bolt when you come close, but tire after a couple of seconds: run after them and you will catch them. See the <a href="bestiary.html">Bestiary</a> before you travel far.</li>
<li>Carry bandages: <a href="skills.html#healing">Healing</a> works while you fight, and healers in every town will bring you back if you fall.</li>
<li>Rest at a camp or inn and let the game save safely. Skill and stat gains come from use, so pick what you enjoy.</li>
</ol>`);

/* ---------------- controls ---------------- */
add('controls', 'Controls', `
<h2>Computer</h2>
${table(['Input', 'Action'], [
  ['<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or arrow keys', 'Walk'],
  ['Hold the right mouse button', 'Walk toward the mouse pointer, as long as you hold it'],
  ['<kbd>Shift</kbd>', `Run, with the keys or the right mouse button (uses ${SF.SPRINT_DRAIN} stamina a second, ${SF.SPRINT_DRAIN * SF.EQ.ENCUMBRANCE[1].stam} with a heavy pack)`],
  ['Click a person, creature or object', 'Select, talk or use it; in war mode, click a selected creature again to attack it. A selected target has a ring at its feet; the one you are attacking is outlined in red'],
  ['<kbd>E</kbd>', 'Interact with what is next to you (talk, open, loot)'],
  ['<kbd>Tab</kbd>', 'War mode / peace mode: you only attack in war mode, with your weapon raised'],
  ['<kbd>Space</kbd>', 'Attack your target (takes war mode first); again to stop. While an action from your bar waits for its target (a held spell, or a skill such as Animal Taming), Space uses it on what you have selected instead'],
  ['<kbd>Q</kbd> / <kbd>Shift</kbd>+<kbd>Q</kbd>', 'Next / previous hostile target in sight (it only selects: never attacks, casts or changes your last target)'],
  ['<kbd>Shift</kbd>+<kbd>E</kbd>', 'Next person in sight: townsfolk, guards, merchants, adventurers, your hireling and other players (it only selects)'],
  ['<kbd>T</kbd>', 'Target current: release a held spell (or a skill waiting for its target) on what you have selected'],
  ['<kbd>G</kbd>', 'Last target: release a held spell on the last one you cast at, attacked or bandaged, even with someone else selected; with nothing held, select it again'],
  ['<kbd>Shift</kbd>+<kbd>G</kbd>', 'Target self: release a held healing or helpful spell on yourself (never a harmful one); with nothing held, select yourself'],
  ['<kbd>F</kbd>', 'Apply a bandage to yourself'],
  ['<kbd>1</kbd> … <kbd>0</kbd> <kbd>-</kbd> <kbd>=</kbd>', 'The twelve slots of the action bar at the bottom of the screen'],
  ['<kbd>Shift</kbd>+<kbd>P</kbd>', 'The Pets window (orders for all your pets or one)'],
  ['<kbd>C</kbd> <kbd>B</kbd>', 'Character (paper doll) / backpack'],
  ['Double-click a creature', 'Attack it (takes war mode first)'],
  ['Double-click a person', 'In peace mode: talk when you stand beside them, otherwise open their paper doll (what they are wearing). In war mode: attack (an innocent asks first)'],
  ['Double-click remains', 'Open them to loot'],
  ['Double-click food, a potion or a bandage in the backpack', 'Use it (eat, drink, bandage yourself); double-click gear to wear or take it off'],
  ['<kbd>L</kbd> <kbd>P</kbd> <kbd>K</kbd> <kbd>M</kbd> <kbd>O</kbd>', 'Journal, spellbook, skills, world map, options'],
  ['<kbd>Enter</kbd>', 'Say something (the words appear over your head)'],
  ['<b>Chat log</b> button by the minimap', 'Read back what was said near you since you opened the game'],
  ['<kbd>Esc</kbd>', 'Cancel, clear target, close a window. A held spell or a waiting target goes first, even with windows open; the next press closes the window'],
])}
<h2>Phone and tablet</h2>
${table(['Input', 'Action'], [
  ['Drag on the ground', 'A virtual joystick: walk in that direction'],
  ['Tap a person, creature or object', 'Select, talk or use it; in war mode, tap a selected creature again to attack it'],
  ['Double-tap a creature, person or remains', 'As a double-click: attack a creature; talk to a person beside you (further away, their paper doll); open remains'],
  ['<b>Peace / War</b> button', 'Switch between peace mode and war mode (also on the paper doll)'],
  ['<b>Attack</b> button', 'Attack your target (takes war mode first)'],
  ['Tap the bones of a fallen creature', 'Loot it'],
  ['Menu button', 'Skills, spellbook, backpack, options'],
  ['<b>Chat log</b> button by the minimap', 'Read back what was said near you; the number on it counts lines you have not read'],
  ['Action bar (one row of six on a phone held sideways, with a 7–12 button for the other six; two rows of six where one row does not fit)', 'Tap a slot to use it; long press for the list of actions; drag a slot with your finger to swap or clear it'],
  ['Long press a spell, skill, item or pet order', '<b>Add to bar</b>: choose one of the twelve slots for it'],
  ['Drag a skill square (or hold anything else, then move)', 'Drop it on any slot of any bar; the open window turns see-through while you carry it'],
  ['<b>Last</b> / <b>Target</b> / <b>Self</b> strip', 'Above the action bar: the same as <kbd>G</kbd>, <kbd>T</kbd> and <kbd>Shift</kbd>+<kbd>G</kbd> (release a held spell)'],
])}
<p>A keyboard or a controller connected to a phone or tablet works as it does on a computer; typing a line never sets off a key.</p>
<p>Every window and action key can be changed in Options &gt; Controls (a first and a second key for every action, walking and running included), including the Targeting group: nearest hostile, next and previous friendly, next creature, party member, pet, set last target, last hostile, last friendly, previous selection, attack last hostile, cancel target and clear selection (no key until you give them one).</p>
<h2>Action bar</h2>
<p>Twelve slots sit at the bottom of the screen, on <kbd>1</kbd> to <kbd>0</kbd>, <kbd>-</kbd> and <kbd>=</kbd>. Drag a spell from the spellbook, a skill (by its square in the Skills window), an item from the backpack, a pet order or anything from the Actions list onto a slot, or click an empty slot (right-click or long press a full one) to choose from a searchable list. Dragging only makes a shortcut: nothing is used, dropped or taken off. Drag slots onto each other to swap them, or off the bar to clear one; lock the bar so nothing moves by accident. Its size and place are in the bar's settings (the cog at its right end); an empty slot stays visible.</p>
<p><b>More bars.</b> The gear button at the right end of the bar opens <b>Action bars</b> (also Options &gt; Interface &gt; Action bars): choose Bar 1 to Bar 4, show bars 2, 3 and 4 (twelve slots each), make each one horizontal or vertical, bigger or smaller, and set the spacing between its buttons. <b>Move bars</b> puts a handle over every bar: drag them anywhere on the screen, then <b>Done</b> (or <kbd>Esc</kbd>). The extra bars start with no keys: give their slots keys with Quick Bind (any key, with Shift, Ctrl or Alt) or in Options &gt; Controls. What is in the slots follows your character online; the layout is kept on this device. A phone held sideways shows only the main bar.</p>
<p>A slot's key belongs to the <i>position</i>: put Animal Taming where Heal was and that key now tames. A key given to an action itself (in Options &gt; Controls or by Quick Bind) stays with the action wherever it sits on the bar.</p>
<p><b>Weapons and gear by the exact item.</b> Drag a weapon, shield or any piece you wear onto a slot (or bind a key to it under Options &gt; Controls &gt; Equipment) and the key equips <i>that very item</i>. Two swords of a different metal, quality or maker are two shortcuts. If the item is broken, banked, sold or lost the slot greys out and says why; it never picks another one of the same kind. Online the server checks the item is yours.</p>
<h2>Gear sets and restocking</h2>
<p>Open <b>Gear sets and restock</b> from the backpack or the bank. <b>Save what I wear</b> stores everything you have on as one of five sets, and <b>Put on</b> dresses you in it again with one press. A set remembers the exact pieces, and they have to be in your backpack: a piece that is banked, broken or gone is left out and named. Sets do not work within 10 seconds of a fight.</p>
<p>The restock list says how much of each thing you want to carry, such as 100 bandages and 50 of a reagent. Beside a banker, <b>Restock</b> tops your backpack up from your bank, as far as you can carry it, and tells you what was missing. <b>Add what I carry</b> fills the list from your backpack.</p>
<p>Each set and the restock can have a key, a mouse button, an action bar slot or a controller position, like every other action.</p>
<h2>Macros</h2>
<p>A macro is a list of actions on one key. <b>Each press does the next step</b>; nothing runs by itself. You have eight, with up to twelve steps each. Open <b>Macros</b> from the Gear sets window or the Actions list. Press <b>Record</b>, do what the macro should do and press <b>Stop</b>, or choose the steps from the list. Name it, move steps up and down, and put it on a key, a mouse button, the action bar or a controller position.</p>
<p>Example: Lesser Mend, then Target self. One press prepares the spell and the next heals you. If you press too early, the macro stays on Target self until your next press. For targets, use the target keys (Target self, Last target, Nearest hostile) rather than the mouse. After half a minute without a press a macro starts at its first step again. The slot on the bar shows the picture of the next step.</p>
<h2>Quick Bind</h2>
<p>Click <b>Bind keys</b> above the left end of the action bar (or Options &gt; Controls &gt; Start Quick Bind), hover any action in the bar, spellbook, skills window, backpack or the Actions list, and press the key you want; a middle or side mouse button works too. <kbd>Delete</kbd> clears a key, <kbd>Esc</kbd> leaves. Nothing is saved until you press <b>Save</b>; <b>Undo</b> and <b>Cancel</b> take changes back, and a key that is already used asks Replace or Cancel. A bar slot can take the key itself (the key runs whatever is in the slot) or the action in it (the key keeps running that spell wherever you move it). While it is on, the game itself does nothing.</p>
<h2>Control profiles</h2>
<p>Options &gt; Controls &gt; <b>Profiles</b> (or the <b>Profile</b> tab above the right end of the action bar) saves your whole controls setup under a name: every key, the twelve action bar slots and the bar's size and place, the controller's three sets of 28 positions and its dead zones, running and stick settings, and a few interface choices (left-handed touch, names, window handling, UI size). <b>Save as new profile</b>, <b>Load</b>, <b>Save</b>, <b>Rename</b>, <b>Duplicate</b> and <b>Delete</b> (it asks first). While a profile is in play, the changes you make are saved to it as you go (Auto-save can be turned off). Profiles stay in this browser on this device and every character here can use them; they are not kept on the server.</p>
<p>To move a setup to another device or share it, <b>Export TXT</b> (a readable list of your keys and bar, with the data the game reads at the end), <b>Export JSON</b> or <b>Copy as text</b>; on the other side, <b>Open a file</b> or paste it. Before anything changes you see what would: changed keys, conflicts, bar slots, spells not in your spellbook, equipment to link again. Choose <b>Replace</b> or <b>Merge</b> and which parts to take. A file never holds your password, account, character, items or targets, and importing never gives you items, spells or skills. Equipment is named by kind and linked again only to the one item of yours that fits; if you have none or several, drag the one you mean onto the slot. <b>Restore previous setup</b> undoes the last load, import or reset; <b>Restore defaults</b> puts back the game's keys, controller and bar layout.</p>
<h2>Precasting and Last Target</h2>
<p>Prepare a spell and it is held for about 30 seconds while you keep walking and swinging. Select someone else, and <kbd>G</kbd> still releases it at your last target, while <kbd>T</kbd> releases it at whoever is selected now. If the last target is gone, hidden, dead, out of range or out of sight, nothing is cast: you are told why and the spell stays held. It is never moved to someone else or to you. A harmful spell on an innocent asks for a second press, as an attack does. Ground, field, chest and rune spells still need their own tap. Healing yourself never changes your last hostile target. Your last target has a dashed ring at its feet, and a small panel above the hotbar shows the held spell, its time left, your selection, your last target and the keys.</p>
<h2>Controller</h2>
<p>Any standard controller works in the browser (Xbox, PlayStation, Steam Deck): press a button once the game is open. Two diamonds appear at the bottom corners: the D-pad on the left, the face buttons on the right. Hold <b>LT</b>, <b>RT</b> or both and the diamonds change: each holds four or eight more actions. A set has 28 positions (D-pad alone, LT, RT, LT + RT) and there are three sets, Combat, Healing and support, Crafting and utility, so 84 positions in all, every one yours to change. There are no combat ability buttons: you arm your swings and your weapon does the rest.</p>
${table(['Button', 'Action'], [
  ['Left stick', 'Walk; click it (<b>L3</b>) to run'],
  ['<b>A</b>', 'Target current: release a held spell or bandage on whoever is selected; in a window, press the highlighted button'],
  ['<b>B</b>', 'Cancel one step (cursor, spell, swing, selection); in a window, go back'],
  ['<b>X</b>', 'Interact (talk, gather, loot, open); in a window, bind the highlighted action'],
  ['<b>Y</b>', 'Last target: release a held spell at your last target'],
  ['D-pad (Combat set)', 'Nearest hostile, next hostile, bandage yourself, previous hostile'],
  ['<b>LT</b> held', 'Support: heal, target self, bandage, last friendly, bandage other, friends, cure'],
  ['<b>RT</b> held', 'Combat: two attack spells, arm your swings, last hostile, War / Peace, and empty places for your own weapons and shield'],
  ['<b>LT</b> + <b>RT</b> held', 'Utility: recall, potion, spellbook, backpack, mount, taming, blacksmithing, mining'],
  ['<b>RB</b> / <b>LB</b> tap', 'Next hostile / next friend (selects only, never attacks)'],
  ['<b>RB</b> + D-pad or right stick', 'Hostiles: previous, next, nearest, last; the right stick picks the one in that direction'],
  ['<b>LB</b> + D-pad or right stick', 'Party members, your pets, friends; the right stick picks the person in that direction (townsfolk, players, your hireling)'],
  ['<b>LB</b> + <b>RB</b>', 'D-pad left / right changes the set; B backpack, Y character, A skills, X spellbook, up journal, down say something'],
  ['Right stick', 'Move the highlight in a window; aim a thrown flask or a ground spell (A places it)'],
  ['<b>View</b> / <b>Start</b>', 'World map / Options'],
  ['<b>R3</b>', 'Set your last target to the selection'],
])}
<p>To change a position, highlight an action in the spellbook, skills, backpack, paper doll or the Actions list with the right stick, press <b>X</b>, then hold the triggers you want and press the button. A position already in use asks first (<b>A</b> replace, <b>B</b> cancel). Options &gt; Controls &gt; <b>Controller layout</b> shows all three sets, lets you pick any action (or link a position to a slot of the action bar), rename sets, set how far the triggers go down before they count, undo and reset. A trigger on its own never does anything, an empty position stays empty (it never falls back to the plain button), and a press counts once. The layout is kept on this device. The old layout (LT runs, RT next target, bumpers open windows) is still there as <b>Legacy</b> in the same window.</p>
<p>Every window moves by its title bar and keeps its place, paper dolls included (several at once). You can keep walking with a window open, with the keys or the left stick.</p>
<p>Windows never stop you walking: the left stick keeps working with the backpack or your skills open, as the keys do.</p>
<h2>The map and the journal</h2>
<p>The <b>world map</b> (<kbd>M</kbd>, or Map in the menu) is a drawn chart turned the way you see the world, north to the upper right. A red arrow marks you, and the line at the top says where you stand. If you are tracking a quest, a dashed line runs from you to it, by way of the next gate or corner when a wall, a moat or a fence lies between; the golden arrow in the world points at that gate or corner too. Both only point: where you walk is up to you. <b>Find me</b> centres the chart on you, <b>My goal</b> shows you and your goal together, and <b>Nearby</b> lists the closest bank, inn, healer, shops and gates with how far and which way; pick one and the chart goes there. Drag to move, pinch or scroll to zoom. The chart shows towns, roads and known dungeon mouths only; what lies inside them is yours to find.</p>
<p>The <b>journal</b> (<kbd>L</kbd>, or tap the errand line on a phone) opens on what to do now: the quest you are tracking, who to go to, how far and which way, and how many steps are left. Under <b>All work</b>, quests you have taken come first, then work on offer with the nearest giver first; the rest is folded away until you open it. <b>Track</b> puts a quest on the errand line and on the map, <b>Stop tracking</b> takes it off. Nothing is accepted until you speak to the giver.</p>
<h2 id="deeds">Deeds and titles</h2>
<p>The journal's <b>Deeds</b> page keeps what your character has done: ${SF.DEEDS.LIST.length} deeds, from the first animal you tame to the last stair of the last dungeon, with how far along you are. <b>Within reach</b> shows the three nearest to done. The harder ones earn a <b>title</b>: press it at the top of the page to wear it in front of your skill title, where others see it when they open your paper doll. You can change it or put it away at any time. Deeds are recognition only: they give no gold, no items and no power. The lord of a dungeon, the champion of a blood altar and the named foes count for everyone who fought them and for their party beside them, not only for the last blow. Practice creatures and creatures raised for a Game Master's event do not count. While you go under a borrowed name or shape, others see only your skill title.</p>
${table(['Deed', 'What to do', 'Title'], SF.DEEDS.LIST.map(d => [esc(d.n), esc(d.how) + (d.online ? ' <i>(online only)</i>' : ''), esc(d.title || '')]))}
<h2>Playing on Steam Deck</h2>
<ul>
<li><b>Desktop Mode:</b> open the game's page in the browser and press F11 (or the browser's full-screen button) for the whole 1280 × 800 screen.</li>
<li><b>Game Mode:</b> in Desktop Mode, add the browser to Steam as a non-Steam game, set its launch options to open the game's page full screen, then start it from your library. In its controller settings choose the <i>Gamepad with Mouse Trackpad</i> layout, so the sticks and buttons reach the game and the right trackpad stays a mouse.</li>
<li>The first time the game sees the Deck's controller it switches Options &gt; Window size to <b>Handheld</b>: bigger windows, health bars, log and buttons for the small sharp screen. Pick another size there at any time.</li>
<li>The touchscreen works like a phone's: drag on the left of the screen to walk, tap to select. The right trackpad works like a mouse.</li>
<li>To type a line, press <b>LB</b> + <b>RB</b> + D-pad down (Legacy: <b>L3</b>) and then <b>Steam</b> + <b>X</b> for the on-screen keyboard.</li>
<li>For a longer battery, cap the frame rate at 30 or 40 in the Deck's performance menu: the game plays the same at a lower frame rate.</li>
</ul>`);

/* ---------------- combat ---------------- */
const armorRows = Object.entries(SF.ARMOR_AR).filter(([k]) => k !== 'none').map(([k, v]) => [cap(k), v]);
add('combat', 'Combat', `
<p>Combat is real-time and skill-based. Ready your weapon, pick a target and the swings follow automatically; you move, heal, drink and cast between them.</p>
<h2>War mode</h2>
<p>Peace is your normal state and is never saved. You attack only from <b>war mode</b> (press <kbd>Tab</kbd>, or the Peace/War button on a phone), with your weapon raised; <kbd>Q</kbd> cycles targets. A creature that strikes you while you stand in war mode with no target becomes your target, unless you called the attack on it off yourself. The server refuses a swing from peace. Weapons have no pressed abilities: each carries one effect that happens on its own (see <a href="weapons.html">Weapons</a>), there are no talent trees and no weapon levels. Every weapon is the best pick in some situation and none is best in all: light blades slip through armour, maces and hammers break plate, and exceptional quality, metals and woods add percentages, not doublings, so the best gear never makes anyone untouchable.</p>
<h2>Hit chance</h2>
<p>The attacker's weapon skill is compared with the defender's: <b>chance = (attack + 50) ÷ (2 × (defence + 50))</b>, kept between 0 and 100%. Equal skills hit about half the time. A higher skill than your target's hits more often, and raising your skill by fighting is how you improve.</p>
<h2>Damage</h2>
<p>Each weapon rolls its damage dice (see <a href="weapons.html">Weapons</a>), then the roll is scaled by <b>50% + Tactics% + Anatomy ÷ 5% + Strength ÷ 5%</b>. At 100 Tactics, 100 Anatomy and 100 Strength a blow lands at 190% of the roll. An exceptional weapon adds 8% to its roll (a poor one loses 8%), and a better metal or wood adds up to 8% more (see <a href="weapons.html">Weapons</a>).</p>
<h2>Armour</h2>
<p>Armour soaks a random part of every blow, between half and all of its rating, so it stops small hits better than big ones. No suit is perfect: armour never takes more than ${Math.round((1 - SF.WEAPON_GAP) * 100)}% of a weapon blow, and daggers, knives, the kryss, the sai and a few keen blades find the gaps and get even more through. Each kind of blow meets each armour differently: maces and hammers do best against plate, blades against cloth and leather. A blow on another player is halved after armour.</p>
<h2>Swing speed</h2>
<p>Every weapon has a speed rating. Swing time shrinks with a higher rating and with more stamina, and is kept between ${SF.SWING_MIN} and ${SF.SWING_MAX} seconds. Running out of stamina slows you down, and some armour makes it worse. A weapon you have just put on is ready once its own delay has passed since your last blow, so changing weapons does not bring a slow one round sooner.</p>
<h2>Reach and archery</h2>
<p>Melee weapons strike at about ${SF.MELEE_REACH} tiles; spears and some two-handed weapons reach further. Bows and crossbows shoot up to ${SF.ARCHERY.range} tiles and use arrows or bolts from your pack.</p>
<h2>Armour and shields</h2>
<p>Armour absorbs part of every hit. Base armour value by family: ${armorRows.map(r => r.join(' ')).join(', ')}. Wearing armour you are too weak for, or heavy metal as a spellcaster, has penalties. A shield with <a href="skills.html#parrying">Parrying</a> blocks part of a physical hit: about half your Parrying as a percentage chance. See <a href="armor.html">Armour &amp; materials</a>.</p>
<h2>Healing</h2>
<p>With bandages and the <a href="skills.html#healing">Healing</a> skill you can heal wounds within ${SF.FIRST_AID.range} tiles. At ${SF.FIRST_AID.cureMin} Healing and ${SF.FIRST_AID.cureMin} Anatomy you can cure poison; at ${SF.FIRST_AID.resMin} and ${SF.FIRST_AID.resMin} you can resurrect another player. Potions are in the table below.</p>
${table(['Item', 'Effect', 'Repeat delay'], Object.values(SF.CONSUMABLES).map(c => [esc(c.n), esc(c.heal ? 'Heals ' + c.heal : c.stam ? 'Restores ' + c.stam + ' stamina' : c.mana ? 'Restores ' + c.mana + ' mana' : c.cure ? 'Cures poison' : c.blast ? 'Explodes for ' + c.blast + ' in a ' + c.radius + '-tile blast' : ''), c.cd + ' s']))}
<h2>Spells in battle</h2>
<p>A spell is prepared, held, then released at a target. Stand still while you prepare it: a step or a hit breaks it. Once it is ready you can walk and run with it. You can prepare a spell ahead of time (<b>precasting</b>) and hold it, so it fires the moment you choose. Right now a prepared spell is held for ${MAGERY.HOLD} seconds.</p>
<h2>Death</h2>
<p>When you die you become a ghost and your belongings stay on your body. Walk to a healer or shrine to return, or press “Return to shrine” after a short wait: it leads to the shrine your soul is bound to (press Interact beside any shrine, alive, to bind it there). Then reclaim your body: when you take your things from it, what you were wearing goes back on by itself, except pieces that were stolen or that you have replaced since. Clothes blessed with a <a href="rare-finds.html#bless">bless deed</a> never leave you. Anyone may loot a body (full loot); see the law below for when that is a crime.</p>
<h2>Greenhand: your first hours</h2>
<p>A new player is a <b>Greenhand</b> for their first 5 hours of play, shown by a green name and the tag (Greenhand). The realm protects a Greenhand:</p>
<ul><li>Creatures that would attack on sight leave you be, unless you strike them first. Your journal tells you when one holds back, so you learn which ones are dangerous.</li>
<li>When you die you keep all your belongings, and your spirit is carried to the nearest healer or shrine. You come back with full health; everyone else comes back with a quarter of theirs.</li>
<li>Other players cannot harm you, and you cannot harm other players or innocent townsfolk. You cannot steal.</li>
<li>The weaker creatures you kill carry a little more gold (6 to 12 more), if they carry gold at all.</li>
<li>Nobody else may loot a creature you killed. You may loot a creature someone else killed only two minutes after it fell.</li>
<li>You cannot help criminals (grey) or murderers (red) or their pets: no healing, curing, blessing, bandaging or bringing them back to life, and no trading or partying with them. If someone in your party turns grey or red, you leave the party (you stay a Greenhand).</li></ul>
<p>After 5 hours of play the standing ends and the full-loot rules of Anniabreen apply to you as to everyone. To give it up early, say <i>I WANT TO REVOKE MY GREENHAND STATUS</i> twice within 30 seconds. It is gone for good.</p>
<h3>Guides</h3>
<p><i>Online only.</i> <b>Guides</b> are experienced players a Game Master has asked to help newcomers; their names carry the tag (guide). As a Greenhand, open <b>Help</b> and press <b>Call a guide</b>, with a few words on what you need if you like. Every guide in the realm sees your call, and you are told who is coming. A guide may step to your side once per call, and you keep one call at a time; it ends after a quarter of an hour if nobody comes. A guide answers calls from the same Help window: <b>Answer</b>, <b>Step to their side</b> (out of combat, never into a dungeon level, an upper floor, a deck or someone else's house), <b>Step back</b> within ten minutes, and <b>Finish</b>.</p>
<h2>The law</h2>
<p>Blue, grey and red, murder counts, guards, full loot and leaving the world have their own page: <a href="law.html">The law of Anniabreen</a>.</p>`);

/* ---------------- skills ---------------- */
const trainersBy = {};
for (const [role, list] of Object.entries(SK.TRAINERS)) for (const s of list) (trainersBy[s] = trainersBy[s] || []).push(role);
const roleName = r => ({ trainer: 'combat trainers', guard: 'guards', smith: 'smiths', miner: 'miners', tailor: 'tailors', tinker: 'tinkers', fishmonger: 'fishmongers', workshop: 'bowyers and carpenters', fletcher: 'fletchers', apothecary: 'apothecaries', reagents: 'reagent sellers', healer: 'healers', rogue: 'the dock fixer in Abeerdoom', beggar: 'the beggar in Abeerdoom', tracker: 'the watch tracker in Abeerdoom' }[r] || r);
const skName = id => (SF.SKILL[id] && SF.SKILL[id].n) || (SF.SKILL_DEFS.find(d => d[0] === id) || [])[1] || id;
let skBody = `<p>There are <b>${SF.SKILL_DEFS.length}</b> skills. Each goes from 0 to ${tenth(SF.SKILL_MAX)}; your total is capped at ${tenth(SF.SKILL_CAP)}, so you will have to choose. Skills rise by use: try things at the edge of your ability. Trainers will teach any skill they know up to ${tenth(SK.TRAIN_CAP)}. Stats (Strength, Dexterity, Intelligence) grow from the skills you use, and each can be locked to rise, hold or fall.</p>`;
for (const [gid, gname] of SF.SKILL_GROUPS) {
  const defs = SF.SKILL_DEFS.filter(d => d[2] === gid).sort((a, b) => a[1].localeCompare(b[1]));
  if (!defs.length) continue;
  skBody += `<h2>${esc(gname)}</h2>` + table(['Skill', 'What it does', 'Needs', 'Trained by'], defs.map(d => {
    const needs = [...d[6].map(x => skName(x)), ...((SK.REQUIRES[d[0]] || []).map(r => skName(r[0]) + ' ' + r[1]))];
    const tr = (trainersBy[d[0]] || []).map(roleName);
    return [`<b id="${d[0]}">${esc(d[1])}</b>`, esc(d[10]), esc(needs.join(', ') || '—'), esc(tr.join(', ') || '—')];
  }));
}
add('skills', 'Skills', skBody);

/* ---------------- magery ---------------- */
let mg = `<p>Magery is the study of the ${MAGERY.SPELLS.length} spells of the spellbook, in eight circles. Higher circles cost more mana and need more skill. Each cast uses one of each listed reagent; reading from a scroll skips the reagents but is harder. Meditation restores mana faster.</p>
<h2>Reagents</h2><p>${Object.values(MAGERY.REAGENTS).map(esc).join(', ')}. Buy them from reagent sellers (Moonglen has the best stock).</p>
<h2>Casting</h2><p>Open the spellbook, pick a spell, prepare it, then release it at a target. Stand still while you prepare it; once it is ready you can walk and run with it. A prepared spell can be held (${MAGERY.HOLD} seconds at present) so you can <b>precast</b> before a fight. Damage spells can be resisted by <a href="skills.html#resistingspells">Resisting Spells</a>, and <a href="skills.html#evaluatingintelligence">Evaluating Intelligence</a> raises your spell damage. Attack spells do <b>double damage to creatures</b>; against other players, townsfolk, guards, pets and summons they do their normal damage, and Earthshaker, which takes a share of hit points, is not doubled.</p>`;
for (let c = 1; c <= 8; c++) {
  const sp = MAGERY.SPELLS.filter(s => s.circle === c);
  if (!sp.length) continue;
  mg += `<h2>Circle ${c}</h2><p class="meta">Mana ${MAGERY.CIRCLE_MP[c]} · circle opens at ${MAGERY.CIRCLE_MIN[c]} Magery</p>` + table(['Spell', 'Chant', 'Role', 'Mana', 'Skill', 'Reagents', 'Range', 'Effect'],
    sp.map(s => [`<b>${esc(s.n)}</b>`, esc(s.chant), esc(s.role), s.mp, s.min, esc((s.regs || []).map(r => MAGERY.REAGENTS[r] || r).join(', ')), esc(s.range ? s.range + ' m' : 'self'), esc(s.desc)]));
}
mg += `<h2>Runes and rune tomes</h2><p><b>Mark Rune</b> stores the place you stand on in a recall rune; <b>Rune Recall</b> takes you back there, and <b>Rune Gate</b> opens a gate to it for anyone to step through. A <b>rune tome</b> (made by Inscription from ${SF.RECIPES_TOME.inputs.blankscroll} blank scrolls and a Rune Recall and a Rune Gate scroll, or bought from reagent sellers) holds up to ${MAGERY.TOME.RUNES} marked runes: open it and put your marked runes in, or take one out again as a rune. When you cast Rune Recall or Rune Gate, every place in your tomes is offered beside your loose runes (and the places in any house rune library you stand beside). Bind Rune Recall scrolls into the tome as <b>charges</b> (up to ${MAGERY.TOME.CHARGES}): a charge recalls you to any place in the tome with no reagents, no mana and no Magery at all, after the spell's usual preparation; moving or being struck breaks it, and the charge is only spent when you arrive.</p>`;
add('magery', 'Magery', mg);

/* ---------------- magic items (UOR-7, src/equipment.js SF.MAGIC_LOOT) ---------------- */
{ const ML = SF.MAGIC_LOOT, N = ML.NAMES, lv = [1, 2, 3, 4, 5], sp = l => l.map(e => esc(MAGERY.SPELL[e[0]].n) + (e[1] > 1 ? ' (level ' + e[1] + '+)' : '')).join(', ');
  let mi = `<p>Strong creatures, dungeon chests and dug treasure sometimes hold <b>magic items</b>. A found magic item is <b>unidentified</b>: it works, but you do not know what it does until <a href="skills.html#itemidentification">Item Identification</a> names it, and a merchant pays only the plain price for it. Identified magic sells for more, never more than twice the plain price together with the material and quality premium.</p>
<h2>Weapons</h2>` + table(['Level', 'Damage', 'Accuracy', 'Durability'], lv.map(l => [l, `${esc(N.dmg[l])} (+${Math.round(SF.MAGIC_DMG[l] * 100)} %)`, `${esc(N.acc[l])} (+${l * 5} skill)`, `${esc(N.dur[l])} (+${Math.round(ML.DUR_STEP * l * 100)} % condition)`])) + `<p>A weapon has damage or accuracy, sometimes accuracy beside damage, sometimes a durability level, and now and then a <b>slayer</b> property: it deals double damage to one family of creatures (half again against a boss of them).</p>` +
  table(['Slayer', 'Bane of'], ML.SLAY_IDS.map(k => [esc(ML.SLAY[k].n), esc(ML.SLAY[k].foe)])) +
  `<h2>Armour</h2>` + table(['Level', 'Defense', 'Durability'], lv.map(l => [l, `${esc(N.def[l])} (+${l} armor)`, `${esc(N.dur[l])} (+${Math.round(ML.DUR_STEP * l * 100)} % condition)`])) +
  `<h2>Wands</h2><p>A wand holds one spell and ${ML.charges(1, () => 0)}–${ML.MAX_CHARGES} charges. Use it from your backpack: the spell takes its usual preparation, then is held and released at a target like any spell, at the wand's own power (no reagents, mana, scroll or Magery, and it never fizzles). The charge is spent when the preparation ends; a broken preparation costs nothing. Wand spells: ${sp(ML.WAND_SPELLS)}.</p>
<h2>Charged jewellery and clothing</h2><p>A ring, bracelet, necklace, cloak, robe, pair of boots or belt may hold one spell with charges. Wear it and use it: its spell goes off on you at once (Blink Step is aimed). Charm spells: ${sp(ML.CHARM_SPELLS)}.</p>
<h2>Where magic is found</h2>` + table(['Creature difficulty', 'Tier', 'Chance of an extra magic item', 'Highest level'], [['50+', 1], ['60+', 2], ['70+', 3], ['80+', 4], ['90+', 5], ['95+ or a boss', 6]].map(([d, t]) => [d, t, Math.round(ML.DROP.chance[t] * 100) + ' %', ML.DROP.lvl[t]])) +
  `<p>Rare drops of strong creatures carry a hidden property one time in three (a boss's always), the best dungeon chests hold magic gear and now and then a wand or charged ring, and every treasure chest level adds to the chance.</p>`;
  add('magicitems', 'Magic items', mi); }

/* ---------------- weapons ---------------- */
const wlist = Object.values(SF.WEAPONS).filter(w => w.id !== 'unarmed');
const madeBy = {};
for (const r of SF.RECIPES) { const it = SF.ITEMS[r.out]; if (it && it.wpn) (madeBy[it.wpn] = madeBy[it.wpn] || []).push(skName(r.skill) + ' ' + (r.diff || r.min || 0)); }
// Optional columns appear on their own when the weapon table carries the data (the planned 49-weapon rework adds them).
const OPT = [['innText', 'Innate property'], ['procName', 'Automatic effect'], ['ppm', 'Procs / min']];
for (const w of wlist) w.procName = w.proc && SF.PROC && SF.PROC.DEFS[w.proc] ? SF.PROC.DEFS[w.proc].n : null;
const optCols = OPT.filter(([k]) => wlist.some(w => w[k] != null));
const wrow = w => [`<b>${esc(w.n)}</b>`, esc(skName(w.skill)), `${w.dmg[0]}–${w.dmg[1]}`, `${SF.swingDelay(100, w, 100, 100).toFixed(2)} s`, w.str, w.two ? '2' : '1', esc(w.ammo ? 'ranged (' + w.ammo + 's)' : w.reach + ' tiles'), ...optCols.map(([k]) => esc(w[k] == null ? '—' : w[k])), esc((madeBy[w.id] || ['found / bought']).join(' or '))];
add('weapons', 'Weapons', `
<p>Weapons use one of four skills: Swordsmanship, Fencing, Mace Fighting or Archery. Unarmed fighters use Wrestling. Damage is the range of one hit before skill bonuses and armour (see <a href="combat.html">Combat</a>). Swing time is shown at 100 Dexterity and full stamina. Strength is the minimum to wield it without penalty.</p>
${filterBox('wt')}
<div id="wt">${table(['Weapon', 'Skill', 'Damage', 'Swing', 'STR', 'Hands', 'Reach', ...optCols.map(c => c[1]), 'Made with'], wlist.sort((a, b) => a.skill.localeCompare(b.skill) || a.dmg[1] - b.dmg[1]).map(wrow))}</div>
<h2>How weapons are balanced</h2>
<p>No weapon is best everywhere and none is useless. Each one leads in some situation: big two-handers hit hardest and slowest and are the answer to plate; maces and hammers crush armour; swords and fast blades cut cloth and leather; daggers are cheap, quick and carry poison through the gaps in any armour; spears and polearms reach further; wide blades hit a second foe; staves and parrying blades guard their wielder; bows and crossbows fight from range. Two-handed weapons cannot take a shield.</p>
<p>Gear matters, but skill matters more. The best exceptional weapon of the best metal or wood rolls 16% higher than a plain one (about a quarter more damage after armour), so a fighter who loses a fine weapon to full loot is set back, not ruined. Magic damage levels add 5% to 25%.</p>`);

/* ---------------- armour ---------------- */
const fam = EQ.FAMILIES;
const defs = Object.values(EQ.DEFS);
const armorFam = Object.entries(fam).filter(([k]) => k !== 'jewelry');
let ar = `<p>Armour comes in families, from cloth to dragon scale. Heavier families protect more but cost mana regeneration for spellcasters and slow your swings. Metal armour and weapons can be made of better and better metals; leather can be made of better hides.</p>
<p>A piece needs the Strength listed below to put on, counting spells that raise it. If your Strength later falls under it (a strength spell wears off, a curse or hex lands, or you give up a point at the stat cap), the piece goes back into your backpack and you are told why. Nothing is dropped.</p>
<h2>Families</h2>${table(['Family', 'Armour', 'Spell penalty', 'Swing penalty', 'Durability', 'Repaired with'], armorFam.map(([k, f]) => [`<b>${esc(f.n)}</b>`, f.ar, Math.round(f.med * 100) + '%', Math.round(f.spd * 100) + '%', f.dur, esc(f.repair ? skName(f.repair) : '—')]))}
<h2>Pieces</h2>${filterBox('pt')}<div id="pt">${table(['Piece', 'Family', 'Slot', 'Strength', 'Weight'], defs.filter(d => d.fam !== 'jewelry').map(d => [`<b>${esc(d.n)}</b>`, esc((fam[d.fam] || {}).n || d.fam), esc((EQ.SLOT[d.slot] || {}).n || d.slot), d.str, d.kg + ' kg']))}</div>
<h2>Metals</h2><p>Mine ore, smelt it into ingots, then forge. Each metal needs a higher Mining skill to dig and a higher Blacksmithy skill to work. Armour and weapons made of a metal gain its durability, and heavier or lighter weight. A weapon also hits harder by a share of its own damage; valorite and mithril are the two top metals, one tougher, one lighter. An exceptional weapon adds 8 % more.</p>
${table(['Metal', 'Mining to dig', 'Blacksmithy to work', 'Durability ×', 'Weight ×', 'Armour ×', 'Weapon damage'], SF.METALS.map(m => [`<b style="color:${esc(m[4])}">${esc(m[1])}</b>`, m[2], m[3], m[5], m[6], (EQ.METAL_ARMOR[m[0]] || {}).prot || '—', '+' + Math.round((SF.MAT_DMG[m[0]] || 0) * 100) + ' %']))}
<h2>Hides</h2>${table(['Hide', 'Skill to work', 'Armour ×', 'Durability ×', 'Resists'], Object.values(EQ.HIDES).map(h => [`<b>${esc(h.n)}</b>`, h.gate, h.prot, h.dur, esc(h.res ? Object.keys(h.res).join(', ') : '—')]))}
<h2>Woods</h2><p>Bows, crossbows and staves gain damage from their wood the same way weapons gain it from metal.</p>${table(['Wood', 'Skill to fell', 'Skill to work', 'Durability ×', 'Weapon damage'], SF.WOODS.map(w => [`<b style="color:${esc(w[4])}">${esc(w[1])}</b>`, w[2], w[3], w[5], '+' + Math.round((SF.MAT_DMG[w[0]] || 0) * 100) + ' %']))}`;
add('armor', 'Armour & materials', ar);

/* ---------------- crafting ---------------- */
const ingr = r => {
  const out = [];
  for (const [k, q] of Object.entries(r.inputs || {})) out.push(q + ' ' + itemName(k));
  for (const l of r.lines || []) out.push(l.qty + ' ' + (l.form ? ({ ingot: 'ingots', log: 'logs', board: 'boards' }[l.form] || l.form) + (r.prim ? ' (' + r.prim + ')' : '') : itemName(l.item)));
  return out.join(', ');
};
const cats = {};
for (const r of SF.RECIPES) (cats[r.cat || 'Other'] = cats[r.cat || 'Other'] || []).push(r);
let cr = `<p>Crafting uses a skill, a station (forge, anvil, bench…) and often a tool. Success depends on your skill against the recipe's difficulty; failure costs part of the materials. Anything a crafter makes can come out <b>Exceptional</b>: weapons, armour, clothes, tools, food, potions, arrows, scrolls, furniture and refined goods. Exceptional gear lasts longer and protects or hits a little better; an exceptional work tool has half again as many uses; exceptional food keeps you well fed a quarter longer; for the rest it is a mark of fine work that players pay for (shopkeepers pay the plain price for anything but gear). Exceptional and plain goods never share a stack. Raw resources (ore, logs, hides, reagents) have no quality. Higher-tier metals and woods need more skill, and your maker's mark shows once you are skilled enough.</p>
${filterBox('rt')}<div id="rt">`;
for (const [c, rs] of Object.entries(cats)) cr += `<h2>${esc(c)}</h2>` + table(['Recipe', 'Skill', 'Min', 'Station', 'Materials', 'Makes'], rs.map(r => [`<b>${esc(r.name || itemName(r.out))}</b>`, esc(skName(r.skill)), r.min || 0, esc([r.station, r.tool && itemName(r.tool)].filter(Boolean).join(' + ')), esc(ingr(r)), (r.qty || 1) + '× ' + esc(itemName(r.out))]));
cr += '</div>';
add('crafting', 'Crafting', cr);

/* ---------------- bestiary ---------------- */
const mkeys = Object.keys(MON).sort((a, b) => MON[a].diff - MON[b].diff);
const lootText = d => Object.entries(d.loot || {}).map(([k, v]) => itemName(k) + (Array.isArray(v) ? ' ' + range(v) : '')).join(', ');
const skinText = d => Object.entries(d.skin || {}).map(([k, v]) => itemName(k) + ' ' + range(v)).join(', ');
const tame = k => SK.TAME_MIN[k] != null ? `${SK.TAME_MIN[k]}` : '—';
add('bestiary', 'Bestiary', `
<p>Creatures, from the weakest to the deadliest. Damage and health are for one creature. <b>Difficulty</b> is the creature's own fighting skill. Many creatures roam, hunt each other and gather in camps, so the same road can be calm by day and dangerous at night.</p>
${filterBox('bt')}<div id="bt">${table(['Creature', 'Health', 'Damage', 'Armour', 'Difficulty', 'Notes', 'Tame at', 'Loot', 'Skinning'], mkeys.map(k => {
  const d = MON[k]; const notes = [d.boss && 'boss', d.ranged && 'ranged', d.ranged2 && 'ranged spell', d.poison && 'poisons', d.strong && 'strong bite'].filter(Boolean).join(', ');
  return [`<b>${esc(cap(d.n))}</b>`, d.hp, range(d.dmg), d.armor, d.diff, esc(notes || '—'), tame(k), esc(lootText(d) || '—'), esc(skinText(d) || '—')];
}))}</div>
<p><b>How they fight.</b> A pack spreads out: its leader comes straight at you and the others take your sides and your back. Put a wall or water behind you, or kill the leader, and they come from the front again. A badly hurt bandit, hound or dire wolf may cry out and run to fetch others of its kind; catch it on the way and nobody comes. Neither happens to a <a href="combat.html">Greenhand</a>.</p>
<p>Skinning a body with a knife gives hides, sinew and meat, which feed <a href="crafting.html">crafting</a> and cooking. Rare drops from tougher creatures can include weapons and armour.</p>`);

/* ---------------- taming ---------------- */
const tamable = Object.keys(SK.TAME_MIN).filter(k => MON[k]).sort((a, b) => SK.TAME_MIN[a] - SK.TAME_MIN[b]);
add('taming', 'Taming', `
<p>With the <a href="skills.html#animaltaming">Animal Taming</a> skill you can befriend wild beasts. A tame creature follows you, fights for you and can be stabled. You have <b>${SK.PET_LIMIT}</b> control slots for followers: a weak animal fills one and a stronger fighter two to four (the table below), so you can keep five rats but only one dread spider and one small pet beside it. In a fight with another player every pet you send attacks, but together they hurt about as much as your hardest hitter alone. The horse you ride fills its slots too.</p>
<ul><li><b>Loyalty:</b> pets are happy or not (from “${esc(SK.LOYALTY.labels[0])}” to “${esc(SK.LOYALTY.labels[SK.LOYALTY.max])}”). Feed them food they like and they stay; neglect makes them leave.</li>
<li><b>Skill:</b> each species needs a minimum Animal Taming. <a href="skills.html#animallore">Animal Lore</a> and <a href="skills.html#veterinary">Veterinary</a> help you control and heal them.</li>
<li><b>Learning:</b> an animal teaches you until your skill is 25 points past its minimum, whether you succeed or fail. Herds of quiet animals live a short walk from most towns: horses, timber wolves, black bears, grey wolves and great harts.</li>
<li><b>Angry beasts:</b> one that comes at you on its own can still be tamed: stand within ${SF.TAME.range} m and it holds still while you try. One that you or your pet struck in the last ${SF.TAME.anger} seconds is too angry, and any blow during the attempt ends it. Some beasts turn on you when you fail, and stay too angry for ${SF.TAME.spurned} seconds.</li></ul>
${table(['Creature', 'Minimum Taming', 'Control slots', 'Eats', 'Health', 'Damage'], tamable.map(k => [`<b>${esc(cap(MON[k].n))}</b>`, SK.TAME_MIN[k], SK.petSlots(k), esc({ veg: 'plants', meat: 'meat', fish: 'fish', any: 'anything' }[SK.DIET[k]] || SK.DIET[k] || '—'), MON[k].hp, range(MON[k].dmg)]))}

<h2>Orders and the Pets window</h2>
<p>Your pets take five orders: <b>Kill</b> (attack what you have selected), <b>Guard</b> (follow you and go for whoever attacks you, then keep guarding), <b>Follow</b>, <b>Stay</b> and <b>Stop</b> (peace: drop the fight and stand passive until your next order). Every order is a check on your control of the pet (80% Animal Taming and 20% Animal Lore against the creature), and a pet that cannot see you does not hear you. Stay, Stop and Guard are remembered when you log out. A pet sent at a creature behind a fence or a wall goes round and in by the gate; if there is no way to it, the pet gives up, tells you so and comes back. Pets following you each keep their own spot behind you, so two horses never stand in one another.</p>
<p>The <b>Pets window</b> (the Pets button under the minimap while you have pets, <b>Shift+P</b>, or the game menu) lists every pet with its health, loyalty, order and control slots, and how many of your ${SK.PET_LIMIT} slots are filled. The top row gives an order to all of them, each pet's row to that pet alone, and Release lets one go after you press it twice. The window moves by its title bar and keeps its place. Every order can have its own key, action bar slot or controller position: use <b>Bind keys</b> and hover a window button, or Options &gt; Controls, category Pets. On a controller the window's buttons are picked with the highlight like any window.</p>
<h2>Pets that learn</h2>
<p>A pet gets better by fighting. Each time it trades blows with a wild creature at least half as tough as itself, it may learn a little: <b>fighting</b> (it hits more often), <b>defence</b> (it is missed more often), <b>tactics</b> (its blows land harder) and <b>toughness</b> (more health). Each of the four learns at most once a minute and more slowly as it nears its limit, so a well-trained pet is hours of real fighting. A pet can grow at most ${Math.round(SK.PET_GROW.cap * 100)}% above its kind; until it has bonded with you it stops at half of that. Sparring with other pets, people or practice dummies teaches nothing, and easy prey (a rat for a boar) teaches nothing either. What a pet has learned stays with it in the stable, in the saddle, as a spirit and when it changes hands. <a href="skills.html#animallore">Animal Lore</a> shows how far it has come.</p>
<h2>Rare coats</h2>
<p>Now and then a wild animal comes back into the world in a rare coat: when a spawner brings a tameable animal back after one was killed or tamed, about <b>one in ${Math.round(1 / RAREHUES.CHANCE)}</b> comes in one of its kind's few rare colours, and its name says so (“a pale ghostly horse”). Tame it and it keeps that coat for life: through the stables, riding, bonding, death and revival, and when you sell or give it to another player through the trade window. A rare coat is for looks only: the animal has exactly the numbers, taming minimum and loot of its kind. A Game Master may also bring one to an event as a prize for whoever tames it.</p>
<p>Rare coats come in three grades: most are <b>rare</b>, about one in five is <b>very rare</b>, and one in fifty is <b>ultra rare</b>: the <b>spectral</b> coat, half see-through, which any of these animals may wear (about one respawn in 50,000). Animal Lore tells you the grade.</p>
${table(['Creature', 'Rare', 'Very rare'], tamable.filter(k => RAREHUES.eligible(SF, k, MON[k])).map(k => [`<b>${esc(cap(MON[k].n))}</b>`, esc(RAREHUES.list(k).filter(h => RAREHUES.grade(h) === 1).map(h => RAREHUES.HUES[h].n).join(', ') || '–'), esc(RAREHUES.list(k).filter(h => RAREHUES.grade(h) === 2).map(h => RAREHUES.HUES[h].n).join(', ') || '–')]))}
<h2>Quality grades</h2>
<p>Every tameable animal is born to one of eight grades, which set a tamed pet's <b>starting</b> fighting, defence, blows and health. Training then adds up to a fifth on top of those. Animal Lore tells you the grade of a wild animal before you tame it, so it pays to look for a strong one.</p>
${table(['Grade', 'Starting numbers', 'How often'], SK.PET_QUALITY.names.map((n, i) => [`<b>${esc(n)}</b>`, (SK.PET_QUALITY.mult[i] > 0 ? '+' : SK.PET_QUALITY.mult[i] < 0 ? '−' : '±') + Math.round(Math.abs(SK.PET_QUALITY.mult[i]) * 100) + ' %', SK.PET_QUALITY.odds[i] >= .01 ? Math.round(SK.PET_QUALITY.odds[i] * 1000) / 10 + ' %' : 'one in ' + Math.round(1 / SK.PET_QUALITY.odds[i]).toLocaleString('en')]))}
<p>A wild animal fights as its kind; the grade counts once it is tamed. The grade stays with the animal for life, and a rare coat can come on top of any grade.</p>
<h2>Pet deeds</h2>
<p>A stablemaster will write a <b>deed</b> for any pet you keep in his stable (its keep paid up to the day). The deed is an item: carry it, bank it, trade it, put it on your vendor or give it away. Whoever brings it to <b>any</b> stable can claim the animal, with its coat, grade and training. Its old bond stays behind, and it bonds with its new owner in time. Hover over a deed to see the animal's grade and numbers.</p>
<h2>Bonded pets</h2>
<p>A pet that has spent ${SK.BOND.secs / 3600} hours of play in the world with you bonds with you the next time you feed it (“Your pet has bonded with you!”). When a bonded pet dies it is not lost: its spirit stays with you, out of sight, still filling its control slots, and is saved with your character. With ${SK.BOND.vet} Veterinary, ${SK.BOND.lore} Animal Lore and a bandage, use <b>Call back a pet's spirit</b> (Abilities) and stand still for ${SK.BOND.time} seconds: Veterinary and Animal Lore are checked, and it comes back beside you with a tenth of its health, still bonded. <b>Let a pet's spirit go</b> frees its slots for good. A pet that changes hands through a trade starts its bond again; a stabled pet keeps what it had. An unbonded pet that dies is gone, as before.</p>
<h2>Bard songs and Discordance</h2>
<p>A bard works on creatures with music instead of a lasso. <b>Peacemaking</b> calms fighters, <b>Enticement</b> draws a creature to where you played, <b>Provocation</b> sets two creatures on each other, and <b>Discordance</b>, Enticement's second song, unsettles one creature, a boss too: it attacks, defends and hits worse by 4% to 28% (the share grows with Enticement, up to 100) for 10 seconds plus a tenth of your skill. Only one creature at a time, and a failed song turns the creature on the bard. The target frame's buttons are Lullaby, Entice, Provoke and Discord.</p>
<h2>Stables</h2>
<p>Every town's stablemaster keeps pets you leave with them: Abeerdoom's King's Mews, Mynoc's Bridle Yard, Brackenwold's stable, Vespar and Moonglen. Talk to one and the stable is at the top of their panel. A pet goes in for <b>${SK.STABLE.fee} gold</b>, which keeps it for a real week; after that it costs ${SK.STABLE.dayFee} gold a day (at most ${SK.STABLE.maxDue}) when you claim it. Fees come from your bank first, then your backpack. Any stablemaster gives your pets back, fed and following.</p>
<ul><li><b>How many:</b> 2 pets, 3 when Animal Taming, Animal Lore and Veterinary add up to 160, 4 at 200, 5 at 240, and one more for every ten points past 90 in each of the three skills once it reaches 100.</li>
<li>Bring the pet within ${SK.STABLE.reach} m of you. Summoned creatures cannot be stabled. A claimed pet needs a free follower place.</li></ul>
<h2>Riding</h2>
<p>Every stablemaster sells a <b>${esc(SK.MOUNTS.horse.n)}</b> for ${SK.MOUNTS.horse.price} gold, tame and saddled; a horse you tame yourself (Animal Taming ${SK.TAME_MIN.horse}) can be ridden too. Walk within ${SK.RIDE.reach} m of your horse, tap it and press <b>Ride</b>, press <b>R</b>, or double-click (double-tap) your horse. Mounted, your walk is as fast as a run on foot, and a gallop (Shift or Sprint) is faster still for half the stamina. Press R or <b>Dismount</b> to get down. A single blow of a quarter of your health or more may throw you from the saddle, and you always fall when you die: your horse waits beside you. You cannot ride onto a ship. The horse you ride still counts as one of your followers and travels with you through stairs, recall and gates. A lance hits a quarter harder from the saddle.</p>
<h2>Travelling together</h2>
<p>Online, pets that follow or guard you come with you down a dungeon's stairs and back, up a house's stairs, through moongates and Rune Gates, by Rune Recall and by ferry, when they are within 24 metres. Pets told to stay or stop wait. One left behind all the same catches up by itself.</p>
<h2>Pack animals</h2>
<p>Every stablemaster also sells pack animals, tame and ready to follow: ${Object.keys(SK.PACK_BEASTS).map(k => `a <b>${esc(SK.PACK_BEASTS[k].n)}</b> for ${SK.PACK_BEASTS[k].price} gold (carries ${SK.PACK_BEASTS[k].wt} wt)`).join(' and ')}. Tap yours and press <b>Pack</b> to load things from your backpack or take them back; stand within ${SK.PACK_REACH} m. It will not carry gold. If it dies, runs wild or is dismissed, its pack falls to the ground where anyone may take it, for ten minutes. A stack too heavy to carry whole comes up in trips: Take and Take all pick up as much of it as you can carry and leave the rest. Unload it before you stable it.</p>
<h2>Selling and giving pets</h2>
<p>On a shard with other players, a pet can change master through the trade window. Open a trade with another player, then press <b>Offer</b> beside one of your pets under <b>Your pets</b>: it shows on your side as a pet deed, and the other player can put gold or items on theirs. When you both accept, the pet follows its new master, keeping its loyalty and hunger.</p>
<ul><li>The pet must be yours, alive, within 8 m of you and at least “${esc(SK.LOYALTY.labels[4])}”: feed a hungry pet first.</li>
<li>Summoned creatures and a loaded pack animal cannot be traded.</li>
<li>The new master needs free control slots for it, so nobody takes in a pet past ${SK.PET_LIMIT} slots.</li></ul>`);

/* ---------------- world ---------------- */
const WPL = require(path.join(ROOT, 'shared/wildplaces.js'));
const annSrc = fs.readFileSync(path.join(ROOT, 'src/anniabreen.js'), 'utf8');
const npcs = [...annSrc.matchAll(/npc\('([a-z_]+)', '([^']*)', [\d.]+, [\d.]+, '([a-z]+)'\)/g)].map(m => ({ role: m[1], name: m[2], town: m[3] }));
// Abeerdoom (v0.86, src/abeerdoom.js): the capital's keepers from AB_PEOPLE, its guards from AB_GUARD_POSTS
const abSrc = fs.readFileSync(path.join(ROOT, 'src/abeerdoom.js'), 'utf8'), abPeople = abSrc.slice(abSrc.indexOf('const AB_PEOPLE'), abSrc.indexOf('];', abSrc.indexOf('const AB_PEOPLE')));
for (const m of abPeople.matchAll(/\['([a-z_]+)', '([^']*)'/g)) npcs.push({ role: m[1], name: m[2], town: 'abeerdoom' });
const abGuards = abSrc.slice(abSrc.indexOf('const AB_GUARD_POSTS'), abSrc.indexOf('];', abSrc.indexOf('const AB_GUARD_POSTS')));
for (const _ of abGuards.matchAll(/'post_[a-z_0-9]+'/g)) npcs.push({ role: 'guard', name: 'guard', town: 'abeerdoom' });
const ROLE = { banker: 'Banker', boat: 'Boat captain', ferry: 'Ferry', fishmonger: 'Fishmonger', fletcher: 'Fletcher', guard: 'Guard', healer: 'Healer', innkeeper: 'Innkeeper', mage: 'Mage', miner: 'Mine stores', packet: 'Packet boat', provisioner: 'Provisions', ranger: 'Ranger', reagents: 'Reagents', scholar: 'Scholar', smith: 'Smith', stable: 'Stables', tailor: 'Tailor', tinker: 'Tinker', workshop: 'Bowyer / workshop' };
const TOWN = { abeerdoom: 'Abeerdoom', vespar: 'Vespar', mynoc: 'Mynoc', skara: 'Brackenwold', skaraland: 'Brackenwold landing', moonglen: 'Moonglen' };
const townNames = Object.assign({}, TOWN);
let wd = `<p>Anniabreen is an original realm: a mainland of forest, ridge and river, a string of river islands, and a handful of towns joined by roads, ferries and packet boats. Towns are protected ground: guards fight there. Wilderness between them is not.</p>\n<p><b>Abeerdoom</b> is the royal capital and the town new characters start in. It stands in the Crownlands, west of the old mainland, on both banks of the River Abbe: West Bank on Exchange Square beside the moated Royal Castle, East Bank across the water (both banks share one ledger), five bridges, the Royal Docks with a packet to Vespar, and a moongate outside the East Gate. Lord Scottish, King of Anniabreen, holds court in the Great Hall from 9 to 18. The cemetery beyond the north-west corner is unguarded: inside its iron fence lie the Royal Mausoleum, the Chapel of Rest, a crypt and rows of graves, and its dead are easy first loot, with more rising at night. North-east of the city is the King’s Mine, where you can mine the mountain face and the whole cave floor (the back of the cave holds better ore); outside it are a forge and anvil, a smith who trains, the mine foreman, and Hammer &amp; Mail for armour and weapons.</p>
<h2>Towns</h2>${table(['Town', 'About', 'Services'], CR.TOWNS.map(t => [`<b>${esc(t.n)}</b>`, esc(t.d), esc((t.services || []).join(', '))]))}
<h2>Shops and prices</h2><p>Every shopkeeper has real stock and a purse. What you buy leaves the shelf, and when a keeper's swords are gone they are gone until more are made from the town's own ore, logs or fish, so a town whose miners are idle runs short of metal goods. Scarce goods cost up to half again the usual price and a glut sells cheaper. A keeper pays you only from the purse, which refills through the day, so sell a big haul across several shops. Cheap goods worth under a coin each, such as bandages, cloth, lockpicks and nails, are bought by the lot: a keeper pays a little over half a coin a bandage, rounded down for the lot, so sell them several at a time. Coins weigh something too: if a keeper's payment would take you past what you can carry, the coins that fit go into your backpack and the rest straight into your bank. Online, each shop's purse is shared by everyone playing: it holds 1,000 gold and refills about 150 gold an hour, and what players spend there tops it up. Bandages, arrows, reagents, food and basic tools never run out, though they cost more when stock is low. The travelling merchant's cargo restocks the town he reaches, unless raiders take it on the road.</p><p>Shops are a safety net, not the best source. Weapons, armour, clothes and work tools from a shop are <b>Poor, shop-made</b>: a little less protection and durability, and a Poor work tool has 75 uses where a crafted one has 100 or more. Plate armour, chainmail tunics and leggings, helms beyond the bascinet and the great two-handed weapons are not sold in any shop at all: they come from player smiths, loot and trade. A crafted good's shop price follows what its materials cost, so a player who makes it, or buys from one, pays less. A shop never pays more for a crafted good than its materials cost a grandmaster, and keepers do not buy bandages, arrows or bolts back.</p>
<h2>Trade between towns</h2><p>Every town has goods of its own and goods it lacks, and its keepers price them so: what the town has plenty of costs less there and sells for less, what it lacks costs more and is paid for better (never past half again the usual price). Carry fish inland from the port, ore and ingots out of the mining town, timber and bows out of the forest, and you are paid more than at home. Each keeper pays only from its purse, so a big haul is sold across several shops and towns. A shop's Buy and Sell tabs say what its town has plenty of and what it wants. Buying ordinary shop goods from one shop to sell to another never pays: that trade is in what you gather and make yourself.</p>
${tradeTable()}
<h3>Trade goods: the trader's run</h3><p>A few goods are made for the road. Each is sold by one keeper of the town that makes it, cheap off a full shelf, and is paid for well in the towns that want it, more the farther they are. They are heavy: a back carries two or three, a pack horse or a ship's hold a load. Every crate sold into a town lowers what that town pays for the next one of the same good, and the town's want comes back slowly over the following hours, so sell a load, then try another good or another town. The home town, and any town that does not want it, buys a trade good back at the usual price, which loses. Every keeper pays from its purse. A good run, a load out and another load back, pays about as well as an ordinary hour of hunting, not more, and the road between is where the robbers are.</p>
${cargoTable()}
<h2>Repairs at a keeper</h2><p>Weapons and armour wear as you fight: a weapon with every blow it lands, armour where you are struck. Worn kit is weaker. Any keeper who works a craft will mend it for gold, in their shop's <b>Repair</b> tab: armourers and smiths mend metal, tailors and tanners mend cloth and leather, fletchers and bowyers mend bows, carpenters mend wooden pieces. The price grows with the wear and with what the piece is worth (${Math.round(SF.NPC_REPAIR.perPoint * 1000) / 10} % of its shop price for each point of condition, at least ${SF.NPC_REPAIR.min} gold). Like any repair it may cost a little of the piece's maximum condition, and a piece worn under 40 % of its first maximum must be replaced. With the right crafting skill and a repair kit you can mend your own kit at a forge, anvil or workbench instead.</p>
<h2>Work orders</h2><p>Smiths, armourers and weaponsmiths, tailors and tanners, carpenters and bowyers' workshops have work for crafters, in their shop's <b>Orders</b> tab. Once an hour per craft a keeper offers you one order, sized to your skill: a small order asks for 5, 10 or 15 of one piece, a large order for a whole set (a suit of plate, a rack of axes, a leather suit) with 5 or 10 of each. Better crafters are asked for exceptional pieces or a coloured metal or better wood. Taking it puts a <b>work order</b> in your backpack; it can be traded like any item. Only pieces a crafter made count, unworn, plain (not magic) and of the quality and material asked; press <b>Hand in</b> at any keeper of that craft as often as you like. A finished order pays half the shop price of the pieces (more for exceptional, material and large orders, at most 1,000 gold, or 600 in the single-player game) out of the keeper's purse, so a keeper with an empty purse asks you to come back later, and gives one reward: coloured ingots, better hides or woods, a fine tool with three times the uses, or a rare dye (ember red, midnight blue, deep forest, old gold, dusk violet) that no shop sells, sometimes already in a dye tub.</p>
<h2>Upstairs</h2><p>Some buildings in Abeerdoom have a second storey: the King’s Rest, with guest rooms off a passage upstairs, and a handful of town houses. Walk onto the wooden stair inside to go up, and step into the opening by the railing to come back down. Upstairs the roof lifts away and you look out over the street; downstairs the floor above is hidden, as in any house you stand in.</p>
<h2>Hearthwake</h2><p>Every winter, from 18 December to 6 January, Anniabreen keeps Hearthwake, its midwinter feast: snow lies in the towns and falls outdoors (Options → Winter snow turns it off), and a lit fir and lanterns stand by every town shrine. Maud Ashgrove, innkeeper of the King’s Rest in Abeerdoom, has three errands for the feast on her Work tab: four pine logs for her hearth, the Hearthwake greeting carried to Brother Cael, Hal Brightwater and Aldous Penwright, and two of the restless dead laid to rest. The last pays a Hearthwake star, a keepsake. Errands taken during the feast can be finished after it.</p>
<h2>Your own ship</h2><p>Bram Keelson at Kingsway Shipwrights on Abeerdoom's docks sells ship deeds: a <b>small sloop</b> (7,500 gold, 7 × 3 paces) and a <b>caravel</b> (9,500 gold, 9 × 3 paces, a bigger hold), paid from your pack and then your bank. Use the deed from your backpack and tap open, deep water beside a pier or the shore. She comes with two keys: one in your pack, one at the bank. Interact by her plank to board. Whoever holds the key gives the orders: say <i>Raise anchor</i>, <i>Forward</i>, <i>Back</i>, <i>Left</i>, <i>Right</i>, <i>Forward one</i>, <i>Turn left</i>, <i>Turn right</i>, <i>Come about</i>, <i>Stop</i> or <i>Drop anchor</i> aloud, or use the helm bar at the foot of the screen, and the tillerman answers. Everyone on deck sails with her. The hold by the forward hatch takes your goods, and anyone aboard may take them out, so lock her planks with the key when you leave her. Whoever is aboard can always step ashore, key or not. Cast <b>Rune Recall</b> on her key to go to her deck wherever she lies. A key can be looted or stolen like anything else, and whoever holds it is her captain. A ship nobody uses wears away and sinks after nine days with her hold; dry-dock her (empty, at a pier) to turn her back into a deed. Ships work the same in the online realm, where the server keeps them: only the key holder's orders are obeyed, other players board by an open plank, and anyone aboard may take from the hold (a Greenhand not from another's ship).</p>
<h2>Healers and the wounded</h2><p>Townsfolk and guards rest to heal. Badly hurt or poisoned, they walk to the town healer or home to bed, and the healers bandage anyone who needs it. Adventurers of the realm set out in pairs for the dungeons, buy supplies first, and come home hurt or laden with loot.</p>
<h2>Paying the town crier</h2><p><i>Online only.</i> At any town bank you can pay the town crier to cry a few words of yours (8 to 90 characters) for 1, 6 or 24 hours, for 50, 225 or 700 gold: a shop, an inn, a guild looking for members. He cries them with your name whenever someone is in earshot. Swearing, web addresses and shouting are refused, and the Game Masters remove abuse.</p><h2>Camps in the wilds</h2><p><i>Online only.</i> Far from the towns, camps come and go: brigands, orcs, lizardmen, ratmen or ogres round a fire, for 45 to 90 minutes, never in the same place for long. Bring down everyone there and the camp is cleared, its fire out and a tent down, and the town criers may tell of it. Some fires belong to friendly travellers, who point the way to a hostile camp they have seen.</p><h2>On the roads</h2><p>The roads are travelled. Out in the wilds you may meet pilgrims bound for a shrine, a pedlar, a lost traveller who will follow you to safety, herds, beast packs or brigands lying in ambush; the farther from a town, the more dangerous. Near Abeerdoom only peaceful folk and the odd lone wolf turn up. Travelling bards walk between the inns and market squares and play when you come near, and every town has a crier who calls the hour and the news: raids, cleared camps, slain bosses, guild wars, murders and ships due in port.</p>\n<h2>Dungeons</h2><p>Dungeons go down by stairs, a few levels deep. Each level is harder than the one above it, and the deepest level holds a boss. Dungeon rock faces can be mined, and the deeper you dig, the better the ore. Nothing down there is protected ground.</p>
${table(['Dungeon', 'Where', 'Levels', 'What waits there'], [['<b>Sunken Bell</b>', 'a drowned ruin on the harbour shore just south-west of Abeerdoom\'s West Gate (an old hatch in north Ashfen still reaches its upper vault)', '3', 'skeletons, spiders, wisps, bell sentinels and drowned captains; the Bellkeeper'], ['<b>Hollowdeep</b>', 'an abandoned mine in the Northern Ridge', '3: upper galleries, drowned shafts, the hollow heart', 'ratmen and lizardmen, then ogres, trolls and earth elementals; the Hollow Mother. The richest ore in the realm, and a forge and anvil in the old miners\' camp by the stairs'], ['<b>Liar\'s Keep</b>', 'a ruined tower on Moonglen', '3: the gatehall, the mirror stair, the throne of lies', 'skeletons, zombies and ratmen, then mummies, ghouls and skeletal mages, then the wraith court and skeletal knights; the False King, who splits into reflections. Some chests are mimics (Detecting Hidden gives them away), and a lever opens a false wall to a hidden vault'], ['<b>Gilt Maw</b>', 'a cave in the north-east cliffs above Vespar', '3: the counting rooms, the vault coils, the hoard', 'alligators and lizardmen, then giant serpents and ogres, then serpent pairs round a hall of gold; the Gilded Wyrm, who calls its brood. Every chest is trapped; hoard piles pay gold but may wake a serpent, and taking more than three on one level brings the Maw\'s poison curse. Golden and agapite ore'], ['<b>Sorrowstone</b>', 'an old crypt in Mirefen, in the Southern Reach', '4: the mourning court, the ossuary, the bone cloisters, the weeping throne', 'mummies, ghouls and skeletal knights, then pale wraiths, then grave knights and liches, then elder liches; the Lich of Sorrowstone, who raises grave knights from the sarcophagi. Bring magic and healing. Tombs hold grave goods but may wake their dead, and robbing more than two on one level draws a pale wraith that mourns them; lighting a candle at a mourning shrine heals you and forgives that shame. The best ore after Hollowdeep: golden, agapite and verite'], ['<b>Wyrmhold</b>', 'a cave in the Greyspine, in the far south-east', '4: the Tithe Gate, the Trophy Halls, the Slaughter Pits, the Red Altar', 'the Crimson Tithe, a blood cult of acolytes, flayers whose blows make you bleed, and priests who call bound daemons, with gargoyles, cyclops and ogre butchers, giant serpents and daemons; the Archdaemon, the strongest boss in the realm, who floods its hall with blood and calls bound daemons. Bring a group. Every chest is trapped; freeing a captive pays but raises the alarm, an offering bowl pays but calls a daemon, and blood channels slow you. The Red Altar is the one place where valorite is common. It is gory: Options → Reduced gore turns heads into effigies and blood into dark water']])}
<h2 id="places">Places in the wilds</h2><p>Off the roads there are ${WPL.SITES.length} small places worth finding: ruins, abandoned camps, wayside shrines, somebody's hiding hole. None is on the map. Come close and you notice it; step up to it to read what is left there. Most days there is something hidden there too: a little coin and goods the region is known for, once in a while a rare find. Somebody who empties it leaves it empty for some hours, and it never fills while anyone is near.</p>
<p>Half of them belong to somebody. ${WPL.SITES.filter(s => s.foe).length} named enemies hold a place each, tougher than others of their kind, though one able fighter can beat any of them. They return within an hour and a half. Each has one trophy for your house that nothing else in Anniabreen drops, for show only and seldom seen.</p>
<p>The strong creatures of a region now and then carry its goods as well: ore and iron near Mynoc, cloth and dyes near Vespar, wood and hides near Brackenwold, scrolls and reagents near Moonglen, arrows, bandages and leather in the south.</p>
<h2>Weather</h2><p>The sky changes by region and by the quarter hour: clear spells, cloud, rain, storms with lightning and thunder, fog (thickest over the Saltmarsh), and now and then snow in the cold north. Everyone in a region sees the same weather, online too. It is atmosphere only: nothing slows you or hurts you, though a storm stirs up the deep sea and rain puts out campfires (kindling will not catch in the rain, and a burning campfire goes out after about twenty seconds of it; a short shower spares it). Dungeons and upper floors have none. Options → Weather chooses Full, Light (fewer drops, no flashes) or Off.</p>
<h2>Night</h2><p>Nights are dark: lamps, braziers, torches, lit windows, campfires and spells carry the scene, and you see a little way around yourself. Night Sight lifts most of the dark for a while. Options → Nights chooses Dark (the default), Darkest, or Classic (the old, lighter night, easier on a dim phone screen). Only the picture changes: creatures see the same in every setting.</p>
<h2>Deep-sea fishing</h2><p>Water with no land within four paces is deep water. Cast into it with a fishing rod (from a headland, a pier end or a ship) and you are deep-sea fishing: harder, so it teaches more, and its own catch: grey sea cod, silverjack and blackwater eel (grill any of them into sea steaks), now and then a huge crownscale for the fishmonger (Fishing 70 and up), and from Fishing 40 a bottle with a letter inside. Read the letter: it names the spot where a ship went down and pins it on your map. Fish the deep water within six paces of that spot and you may haul the wreck's locked chest ashore beside you, trapped and full like a dug treasure chest; the better your Fishing when you found the letter, the richer the wreck. From Fishing 50, outside towns, something huge may take the line and come ashore after you: a serpent, more often in a storm, and a rich wreck brings one too.</p>
<h2>Warbands</h2><p><i>Online only.</i> Every couple of hours a host of raiders musters in the wilds. The town criers call it, and the map shows its banner, its road and the town it is after. It gathers for ten minutes, marches on the town and camps before its fields; it never enters protected ground. Fight it anywhere on the way. Once enough raiders have fallen the chief comes out, and when the chief dies the band is broken. Everyone who did enough gets a share of the hoard in the bank: harm dealt and wounds healed count in full, blows taken count half, and it is one share per account. The band's strength follows how many are fighting and how skilled they are, so a few new characters can take part. A band nobody breaks goes home.</p>
<h2>Cemeteries</h2><p>Every town has a fenced cemetery a short walk outside its guard zone, with a gate and a path back to town. The dead walk there: skeletons, zombies and ghouls by day, more of them at night with a skeletal knight, and now and then a lich rises after dark. It is the place for a new character's first loot and practice: bone armour, plain weapons, bandages and garlic turn up on the bodies. The guards do not reach it, so mind the knight and the lich at night.</p>
<h2>Townsfolk</h2><p>Named townsfolk keep homes, work and daily routines. They chat about the hour, the weather and recent trouble, spend the evening at the inn, and those out for a stroll go indoors when it rains. The ones below are in the current game.</p>`;
for (const t of Object.keys(townNames)) {
  const list = npcs.filter(n => n.town === t && n.role !== 'guard');
  const guards = npcs.filter(n => n.town === t && n.role === 'guard').length;
  if (!list.length && !guards) continue;
  wd += `<h3>${esc(townNames[t])}</h3>` + table(['Name', 'Role'], list.map(n => [`<b>${esc(n.name)}</b>`, esc(ROLE[n.role] || cap(n.role))]).concat(guards ? [['Guards', guards + ' on watch']] : []));
}
add('world', 'Anniabreen', wd);

/* ---------------- housing ---------------- */
add('housing', 'Housing', `
<p class="lead">Own a house, furnish it, store your goods in it and let a hired vendor sell for you. Houses work in the single-player game and online; hired vendors and the public-house rules are online only. <b>Status:</b> playable offline, built and tested online. Online play is open now as a free beta.</p>
<h2>Player houses (online)</h2><p>buy a deed from Mynoc's master builder (paid from your pack, then your bank), survey open wild land and place a cottage, hall or corner house. Your house comes with two keys (one in your pack, one in your bank); its door is locked to everyone but you, your co-owners, your friends and whoever carries a key. Stand by the door and tap <b>House sign</b> to rename it, open it to the public (anyone may walk in, never the banned, and the nearest town's crier calls it) or make it private again, add friends and co-owners from the people near you, ban or put someone out, or change the locks (500 gold: every old key stops working). Your own house, or a friend's, is a safe place to log out, and no spell carries a stranger inside. <b>Storage:</b> the sign's Storage button lets the owner and co-owners lock things down where they stand (a cottage holds 40 to 50, a hall 90 to 110, the corner house 160): nobody can pick up, move or steal a locked-down item, and it stays through every restart. Lock down a tinker's lockbox as a <b>secure container</b> and choose who may open it (only you, co-owners, friends or anyone); it holds 125 stacks. Gold belongs in the bank, not in a house. Release puts a thing back in your backpack. Things dropped loose on your floor stay while the house stands (up to 125 stacks). <b>Upkeep:</b> every week a house costs about 4 % of its deed (a timber cottage 1,200 gold, a granite hall 3,400), paid by itself from the house's upkeep purse and then from the owner's bank, even while you are away. At the sign the owner or a co-owner can fill the purse up to 8 weeks ahead, and pay any weeks owed at once. A house that owes 3 weeks can lock nothing more down; after <b>4 unpaid weeks</b>, or <b>90 days</b> without a visit from its owner or a co-owner, it <b>falls</b>: the house is gone and everything it held, with the purse's gold, lies in its ruins for anyone to take, for an hour. You are warned when you log in. Time the server is down never counts. <b>Changing hands:</b> the owner can turn the house back into its deed at the sign (stand inside, a minute out of combat, everything released, no vendors, nothing owed; this week's upkeep so far is paid and the rest of the purse comes back), or give it to someone standing beside them, who must accept: the lists are cleared and the locks changed for the new owner, and a house still under its first name ("Halden's timber cottage") takes the new owner's; a name you chose stays. The architect buys deeds back at 70 % of the price, so a deed can be sold or traded like any item (coins you cannot carry go into your bank). <b>Selling a house as it stands:</b> open a trade with the buyer and press <b>Offer title deed</b> under Your house. The buyer sees the house's name, where it stands, how many things are inside and what is in its upkeep purse, and puts gold or items on their side. When you both accept, the house is theirs <b>with everything in it</b> (lock downs, secure containers and their contents, the purse): the lists are cleared, the locks are changed and the buyer gets two new keys. Nothing owed, no hired vendors, and the buyer's account must not own a house already.</p>
<h2>Player houses (single-player game)</h2><p>the offline game has houses too. Oswin Marl at Beam &amp; Measure in Mynoc sells the deeds and the surveyor's rod (he buys an unused deed back for 70 %; coins you cannot carry go into your bank). Unroll a deed in the wilds: the plans turn green where the land will take a house and red, with the reason, where it will not (towns, roads, camps, things people gather). One house per character; its door opens for you alone. Stand inside and tap <b>House sign</b> to rename it, lock things down (they stay where you set them, across saves), fill the upkeep purse or take the house down for the deed. A week's upkeep falls due after each week of <i>play</i>, from the purse and then your bank; four unpaid weeks, or 90 days of play without coming near it, and it falls, leaving what it held in the ruins.</p>
<h2>House looks</h2><p>the owner chooses how a house looks: tap <b>House sign</b>, then <b>House looks…</b>. The roof can be russet, moss green, heather blue, golden or charcoal; a whitewashed cottage can be limewashed cream, rose, pale blue or sage; the garden can be a doorstep with pots and wood, flowers along the walls, a kitchen garden with beds and hives, blossom trees, clipped hedges, or bare ground; the windows can be lit in the evening, all night or never; and inside you choose the floor and whether a fireplace stands on the back wall. Each new choice uses up one deed, which you carry to the sign. Only crafters make the deeds, and no shop sells them: carpenters make roofing, garden and floor deeds, tailors limewash, tinkers the lamps that burn all night, and smiths flagstones and the fireplace. The plain looks need a skill of 50 to 55; the finest need 75 to 82. Going back to how the house was built is free. A look changes only the picture: size, storage, upkeep and locks stay the same. A house nobody has touched has a chimney that smokes in the morning and evening, and pots by the door. Online everyone sees your choice.</p>
<h2>Furniture and decorating</h2><p>carpenters make seventy-five pieces at a workbench: chairs, stools, benches, settles, tables, a writing desk, chests, cabinets, wardrobes, a linen press, chests of drawers, shelves, bookcases, weapon and bow racks, beds, market stalls, signposts, a notice board, planters, troughs, lanterns, banners, kegs and barrels. Anything made of logs takes any wood you can work and keeps it in the name ("Oak bookcase"), and can come out Exceptional. Tailors make rugs, banners and a dress form, tinkers a candelabra and a standing mirror. See the Furniture recipes on <a href="crafting.html">Crafting</a>. Lock a piece down in your house and it stands there as itself; the house's Storage window turns it (chairs four ways, most pieces two) and moves it a quarter pace at a time, never into a wall. It counts as one lock down. <b>Decorating:</b> in your own house (or one you co-own) a <b>Decorate</b> button opens a small house toolbar: choose a lock down with ◀ ▶ or by clicking it, then nudge it with the four arrows, <b>Raise</b> or <b>Lower</b> it (stack a plate on a table or books on a shelf), <b>Turn</b> it, or tick <b>Fine</b> for tiny steps. <b>Lock down…</b> locks something from your backpack where you stand, <b>Release</b> takes it back. Everything you lock down stands in the house as itself, rares, candles, books and plates as much as furniture, and stays there for good; anything merely dropped decays after an hour, in a house as anywhere. The bar shows how many lock downs the house holds (a cottage 40 or 50, a hall 90 or 110, a corner house 160). It works with a controller (right stick or D-pad, A, B closes it) and never takes W A S D. <b>Home crafting stations:</b> a small forge, an anvil, a workbench, an alchemy table, a stone hearth, a spinning wheel and a loom are furniture too (smiths, carpenters, tinkers, tailors and apothecaries make them or sell them). Locked down in your house they work as the forge, anvil, workbench, alchemy still, cooking fire, spinning wheel and loom for you, your co-owners and your friends while you stand inside; an anvil still needs a forge within 2 m. Merchants do not buy furniture: sell it to other players, or on your vendor. Online and in the single-player game.</p>
<h2>Rares</h2><p>decorations nobody makes and no keeper sells: a drowned chapel bell, a heap of liars' masks, deepglow crystals, a gilded idol, a ghostlight lamp, a weeping grave angel and more, each from one dungeon's art. A dungeon's boss sometimes carries one of its own dungeon's rares; strong creatures anywhere, the deepest dungeon chests and dug treasure chests now and then hold one; during Hearthwake the creatures of the wilds may carry a Hearthwake fir or a wreathed feast lantern. Rares are collected and traded for show: no merchant buys them, they have no stats, and they lock down in your house like furniture (turned and moved the same way).</p>
<h2>Rare finds</h2><p>Some rares are not carried by anyone: they turn up on their own, lying on the ground at fixed spots. A <b>fruit basket</b> on a kitchen table, <b>dusty wine bottles</b> in an inn's cellar corner, a <b>stack of old books</b> in a library, a <b>forgotten frying pan</b>, a <b>skull candle</b> in a chapel or a <b>vase of dried flowers</b>, and at the bottom of each dungeon one of that dungeon's own rares. A spot holds one find at a time and lies empty for one to three days after somebody takes it; a find nobody picks up crumbles after a day. Whoever reaches it first walks up and picks it up.</p>
<h2>Things on the ground</h2><p>Anything you drop lies on the ground as itself, drawn like its picture in your backpack: a sword, a stack of arrows, a loaf of bread. Each drop lies by itself, a step from the last, so you can set out a row of things. Tap one to see what it is, and <b>Pick up</b> takes the whole stack. Things on the ground stay for an hour and then decay, in a house too unless you lock them down there; locked-down things stay for good. Bodies, ruins and heaps keep their own bag.</p>
<h2>Rune libraries</h2><p>lock a rune tome down in your house and it becomes a <b>rune library</b>. Standing beside it, you cast Rune Recall or Rune Gate and choose one of its places as if the tome were in your pack, or spend one of its charges (no reagents, mana or Magery). Anyone may bind their own Rune Recall scrolls into it as charges, a gift to the house. In a public house every visitor may use it (the banned never); in a private one only you, your co-owners and your friends. Its places change only when the owner or a co-owner releases it, adds or takes out runes and locks it down again. Online, and in the single-player game for your own house.</p>
<h2>Hired vendors (online)</h2><p>buy a contract of hire from the master builder and place a vendor in your house. Hand it goods with a price and a short description; visitors buy with their own or their bank's gold. It draws a daily wage from what it takes and quits if it cannot be paid. The owner of a house may send any vendor out of it: its goods and gold go to its hirer's bank.</p>
<p>Keeps, towers and castles are not available yet: ${soon('planned')}</p>`);

/* ---------------- rare finds (docs/design/RARE_DROPS_PLAN.md) ----------------
   Written from the game's own tables (SF.RARES.DROPS). While its switch is off nothing here drops, and the page says so by itself. */
{
  const D = SF.RARES.DROPS, S = D.ON ? '' : ' ' + soon();
  const FAM = { undead: 'The undead', tithe: 'The Crimson Tithe', daemons: 'Daemons', vermin: 'Vermin', predators: 'Beasts of prey', criminals: 'Bandits and footpads', constructs: 'Constructs',
    harpies: 'Harpies', orcs: 'Orcs', arachnids: 'Spiders', lizardfolk: 'Lizardfolk' };
  const nameOf = id => { const c = D.cloth(id); return c ? SF.itemName({ id: c.base, rhue: c.hue.id }) : SF.ITEMS[id].n; };
  const cells = pool => [1, 2, 3].map(g => esc([...new Set(pool.filter(id => D.grade(id) === g).map(nameOf))].join(', ')) || '–');
  const rows = (pools, label) => Object.keys(pools).map(k => [`<b>${esc(label(k))}</b>`, ...cells(pools[k])]);
  const head = ['Where', 'Rare', 'Very rare', 'Ultra rare'], first = s => s[0].toUpperCase() + s.slice(1), hours = s => s / 3600;
  add('rare-finds', 'Rare finds', `
<p class="lead">Now and then a creature, a deep chest or a dug treasure holds something nobody can make: a decoration for your house, a piece of clothing in a colour no dyer has, or a named cloak.</p>
${D.ON ? '' : `<p>${soon()} The finds on this page are built but not in play yet, so nothing drops them today and the details may change. The rares you can find now are on <a href="housing.html#rares">Housing</a>.</p>`}
<h2>The three tiers${S}</h2>
<p>A find is <b>rare</b>, <b>very rare</b> or <b>ultra rare</b>. Point at it, or tap it, and its name is orange, violet or gold, with the tier written under it. Tougher creatures give better odds, and a dungeon's boss the best of all; an ultra rare never comes from the weakest creatures.</p>
<p>Every find but one, the bless deed below, is for show. It gives no strength, no gold and no better armour: a rare cloak protects exactly as the plain one does. No keeper buys finds, so their price is whatever another player will pay, and they can be looted from your body like anything else you carry.</p>
<h2 id="bless">The clothing bless deed${S}</h2>
<p>A <b>very rare</b> deed that you use on one piece of clothing. Tap the deed, press <b>Bless clothing…</b> and choose the piece, carried or worn. The deed is used up, and from then on the piece is <b>blessed</b>: it stays with you when you die, and no thief can take it. Its name says so.</p>
<ul><li>It works on shirts, trousers, robes, cloaks, capes, tabards, cloth caps, cloth gloves, shoes, boots and belts, in rare colours too, and on named cloaks. It does not work on armour, weapons, jewellery or clothes that hold a spell.</li>
<li>You can trade the deed, and you can trade a blessed piece: it stays blessed for its new owner. A piece you drop on the ground is anyone's.</li>
<li>The deed itself is <b>not</b> blessed. Until you use it, it can be looted and stolen.</li>
<li>It comes from strong creatures, deep chests and dug treasures, from bandits and footpads, and from the Crimson Tithe.</li></ul>
<h2>Who can find one${S}</h2>
<ul><li>The kill must be yours or your pet's. Creatures that fall to guards or to each other hold no finds.</li>
<li>While you are a <b>Greenhand</b> you find plain rares only.</li>
<li><b>Move on after a big find.</b> Once a spot's creatures have given a very rare or ultra rare find, that spot gives neither for ${hours(D.DRY.high)} hours, and only half as many rares for ${D.DRY.half / 60} minutes.</li></ul>
<h2>Found by${S}</h2>
<p>A very rare or ultra rare find carries a line saying who found it, where and on what day. In the online realm an ultra rare also says how many of its kind had been found by then (“The 3rd ever found.”). The line is written once, as the find drops, and stays with it whoever owns it later.</p>
<h2>In the dungeons${S}</h2>
<p>A dungeon's finds come from its boss and its creatures, better the deeper you go. The rare and very rare ones also turn up in chests, dug treasures and on strong creatures elsewhere.</p>
${table(head, rows(D.DENS, k => first(D.PLACES[k])))}
<h2>From creatures${S}</h2>
${table(head, rows(D.FAMILY, k => FAM[k] || first(k)))}
<h2>In the wilds of each region${S}</h2>
<p>These come from the creatures of the open country around each town.</p>
${table(head, rows(D.REGIONS, k => 'Around ' + D.PLACES[k]))}
<h2>Clothes in rare colours${S}</h2>
<p>${D.HUES.length} colours that no dye tub holds, from ${esc(D.HUES[0][1])} to ${esc(D.HUES[D.HUES.length - 1][1])}. The cloth never wears out, and it can be neither dyed over nor washed.</p>
<h2>Named cloaks${S}</h2>
<p>${D.CLOAKS.length} back capes with a name, a colour and a hem of their own. The ${D.CLOAKS.filter(c => c[4] === 3).length} ultra rare ones also smoulder at the hem, sparkle, or are half see-through.</p>`);
}

/* ---------------- coming soon ---------------- */
add('coming-soon', 'Coming soon', `
<p>This wiki documents only what is in the current game (version ${esc(G.version)}). These things are planned and are <b>not</b> in it yet; they may change or arrive in a different form.</p>
<ul>
<li><b>The full launch of a public online realm.</b> The online game is open now as a free beta; no launch date is set.</li>
${SF.RARES.DROPS.ON ? '' : '<li><b><a href="rare-finds.html">Rare finds in three tiers</a>:</b> more decorations, clothes in colours no dyer has, and named cloaks.</li>\n'}<li><b>Dragons:</b> three kinds in lairs of the far wilds, to hunt with friends or, for the best tamers, to tame.</li>
<li><b>Keeps, towers and castles</b> as player buildings, and <b>player settlements.</b></li>
<li><b>Real-hardware checks of Steam Deck play.</b> Controller support is in the game and passes its tests; it has not yet been tried on real handheld hardware.</li>
</ul>
<p>The full launch is planned for later. Until then you can <a href="https://test.anniabreen.com/">play the open beta</a>; its characters are wiped before launch, and everyone who plays and adds an email keeps their character names and gets a beta cape and a title.</p>`);

/* ---------------- Markdown prose pages ---------------- */
for (const p of MDPAGES) {
  const r = mdr.render(p.body, { link: h => ({ href: h }), image: s => s });
  add(p.id, p.fm.title, r.html, p.fm.description);
}

/* ---------------- write ---------------- */
fs.mkdirSync(OUT, { recursive: true });
for (const [id, html] of Object.entries(pages)) fs.writeFileSync(path.join(OUT, id + '.html'), html);
for (const f of ['wiki.css', 'wiki.js']) fs.copyFileSync(path.join(__dirname, 'assets', f), path.join(OUT, f));
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(pages).map(id => `<url><loc>${WIKI_URL}${id === 'index' ? '' : id + '.html'}</loc></url>`).join('\n')}\n</urlset>\n`);

// Safety check: nothing from the classic games' IP may leak out of the data fields.
const banned = /britannia|ultima|origin systems|\bclumsy\b|uus jux|\bGM password\b/i;
for (const [id, html] of Object.entries(pages)) { const m = html.replace(/Ultima Online/g, '').match(banned); if (m) { console.error('banned term "' + m[0] + '" in ' + id); process.exit(1); } }
console.log(`wiki: ${Object.keys(pages).length} pages from game v${G.version} -> ${OUT}`);
