// The date a Royal Dispatch carries (owner, 2026-12-23: "More from the Forge" was drafted 19 December, went live 23 December and
// showed the 19th): a dispatch takes its date from the day it goes live, never from the day it was drafted.
//   live day = the day (Warsaw time) the commit that added the file landed on the branch being built (main for the website).
// The front-matter `date` is only a fallback: for a checkout without history (shallow), for a dispatch not committed yet (a
// preview), and for the dispatches from before this rule (they landed in bulk later than the days they record; LIVE_FROM).
// pages.yml and news-discord.yml check out the whole history (fetch-depth 0) so the website and #dev-log use the live day.
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');

const LIVE_FROM = '2026-12-20';   // dispatches that landed from this day on take their live day
const ROOT = path.resolve(__dirname, '..', '..');
const day = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const git = args => { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
let shallow;

// the Warsaw day the commit that added `file` landed, or '' when the history can't tell
function landedDay(file) {
  if (shallow === undefined) shallow = git(['rev-parse', '--is-shallow-repository']) !== 'false';
  if (shallow) return '';
  const rel = path.relative(ROOT, path.resolve(file)).split(path.sep).join('/');
  const t = git(['log', '--diff-filter=A', '--format=%cI', '--', rel]).split('\n').filter(Boolean).pop();
  return t ? day(new Date(t)) : '';
}

function liveDate(file, fm = {}) {
  const landed = landedDay(file);
  if (landed && landed >= LIVE_FROM) return landed;
  const own = fm.date ? String(fm.date).slice(0, 10) : (path.basename(file).match(/^\d{4}-\d\d-\d\d/) || [])[0];
  return own || landed || day(new Date());
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = iso => { const [y, m, d] = String(iso).split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };   // 2026-12-23 → 23 December 2026

module.exports = { liveDate, landedDay, longDate, LIVE_FROM, warsawDay: day, MONTHS };
