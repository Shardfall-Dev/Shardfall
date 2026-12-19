'use strict';
// Visitor counting and search-engine verification for the website and the wiki (owner, 2026-12-19).
// Everything comes from site/content/site.json; with nothing filled in, no page changes at all.
//   analytics.cloudflareToken  Cloudflare Web Analytics site token (cookieless, no personal data stored)
//   verification.google        content of Google Search Console's <meta name="google-site-verification"> tag
//   verification.bing          content of Bing Webmaster's <meta name="msvalidate.01"> tag
// A bad value stops the build: a typo here must not ship a broken tag.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function check(cfg) {
  const a = (cfg.analytics || {}).cloudflareToken || '', v = cfg.verification || {};
  if (a && !/^[0-9a-f]{32}$/.test(a)) throw new Error('site.json: analytics.cloudflareToken must be the 32-character token from Cloudflare Web Analytics');
  for (const k of ['google', 'bing']) if (v[k] && !/^[\w-]{8,100}$/.test(v[k])) throw new Error(`site.json: verification.${k} has odd characters`);
}
function headExtra(cfg) {
  check(cfg);
  const a = (cfg.analytics || {}).cloudflareToken || '', v = cfg.verification || {};
  let h = '';
  if (v.google) h += `<meta name="google-site-verification" content="${esc(v.google)}">\n`;
  if (v.bing) h += `<meta name="msvalidate.01" content="${esc(v.bing)}">\n`;
  if (a) h += `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${a}"}'></script>\n`;
  return h;
}
// Footer sentence, only while the counter is on (the privacy page rule: say what is collected).
const footNote = cfg => ((cfg.analytics || {}).cloudflareToken ? '<p class="foot-legal">We count visits with Cloudflare Web Analytics: no cookies, no advertising, no personal profile of you.</p>\n' : '');
module.exports = { headExtra, footNote, check };
