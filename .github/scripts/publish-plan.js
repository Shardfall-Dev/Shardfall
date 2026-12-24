// What may go on the public site now, and does it need a round of game tests first? Used by pages.yml (docs/AUTOMERGE.md, "Publishing").
//   node .github/scripts/publish-plan.js plan      writes route=publish or route=full to $GITHUB_OUTPUT. Any doubt or error: full.
//   node .github/scripts/publish-plan.js compose   turns this checkout of main into exactly the tree to publish. Any doubt: exit 1.
// Two commits describe what is public:
//   game  the newest commit on main whose exact tree passed a full round. The round leaves a job named "Full round passed for tree
//         <tree>" (ci.yml), so a pull request's own round counts when the merge left the same tree.
//   site  the newest commit on main the website may come from: walk forward from `game` and stop before the first commit that
//         changes website and game together, because its pages wait for its game.
// The published tree is `site` with every game file as it is in `game`. Both only move forward along main, and deploys run one at
// a time and work this out when they start, so a slow run can never put an older site or game over a newer one.
'use strict';
const fs = require('fs'), { execFileSync } = require('child_process');

const SITE = [/^site\//, /^tools\/site\/(?!lock_game\.js$)/, /^tests\/check-site\.py$/, /^tests\/site-smoke\//, /^docs\/website\/FEATURE_STATUS\.md$/];
// no check reads these and nothing is built from them; the first four are what changed-code.sh calls docs
const DOCS = [/\.md$/, /^docs\/.*\.(txt|png|jpe?g|gif|svg)$/, /^\.claude\/(skills|agents)\//, /^LICENSE$/, /^docs\/archive\//, /^marketing\//, /^tools\/discord\//];
const kind = f => SITE.some(r => r.test(f)) ? 'site' : DOCS.some(r => r.test(f)) ? 'docs' : 'game';   // everything unknown is game
const LOOK_BACK = 80;   // commits on main searched for a passed round

const git = (args, opt = {}) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
const lines = s => s.split('\0').filter(Boolean);
const changed = (a, b) => lines(git(['diff', '--name-only', '--no-renames', '-z', a, b]));
const history = tip => git(['log', '--first-parent', '-n', String(LOOK_BACK), '--format=%H %T %P', tip]).trim().split('\n').map(l => { const [sha, tree, parent] = l.split(' '); return { sha, tree, parent }; });
const kinds = c => c.kinds ||= new Set(c.parent ? changed(c.parent, c.sha).map(kind) : ['game']);

// passed(commit) -> did this commit's exact tree pass a full round? Throws when it cannot tell.
async function state(tip, passed) {
  const log = history(tip);   // newest first
  let g = -1;
  for (let i = 0; i < log.length && g < 0; i++) if (await passed(log[i])) g = i;
  if (g < 0) return null;
  let s = g;
  while (s > 0 && !(kinds(log[s - 1]).has('game') && kinds(log[s - 1]).has('site'))) s--;
  return { log, game: log[g], site: log[s], waiting: log.slice(0, g).filter(c => kinds(c).has('game')) };   // waiting: game changes no round has passed yet
}

async function plan({ sha, ref, event, before, full }, passed) {
  if (ref !== 'refs/heads/main') return ['full', 'not on main'];
  if (full) return ['full', 'a full round was asked for'];
  const st = await state(sha, passed);
  if (!st) return ['full', `no full round has passed on the last ${LOOK_BACK} commits`];
  const at = st.game.sha.slice(0, 8);
  if (st.game.sha === sha) return ['publish', 'a full round already passed for exactly this tree'];
  if (!st.waiting.length) return ['publish', `only website and docs files changed since ${at}, which passed a full round`];
  if (st.site.sha !== sha) return ['full', 'a commit that changes website and game together has not passed a full round'];
  const n = event === 'push' ? st.log.findIndex(c => c.sha === before) : 1;   // the commits this run is for; a manual or queue start is for the last one
  if (n < 1) return ['full', 'cannot tell which commits were pushed'];
  if (st.log.slice(0, n).some(c => kinds(c).has('game'))) return ['full', 'game files changed'];
  return ['publish', `only website and docs files changed; the game stays at ${at} because ${st.waiting.map(c => c.sha.slice(0, 8)).join(', ')} has not passed a full round (re-run its failed jobs, or start this workflow with "full")`];
}

function compose({ site, game }) {
  git(['checkout', '-q', '--detach', site.sha]);
  const differ = () => changed('--cached', game.sha).filter(f => kind(f) === 'game');
  const files = differ();
  if (files.length) {
    const inGame = new Set(lines(git(['ls-tree', '-r', '-z', '--name-only', game.sha])));
    const run = (args, list) => list.length && git([...args, '--pathspec-from-file=-', '--pathspec-file-nul'], { input: list.join('\0'), env: { ...process.env, GIT_LITERAL_PATHSPECS: '1' } });
    run(['rm', '-q', '-f'], files.filter(f => !inGame.has(f)));
    run(['checkout', '-q', game.sha], files.filter(f => inGame.has(f)));
  }
  if (differ().length || git(['diff', '--name-only']).trim()) throw new Error('the composed tree does not hold the game that passed');
}

async function api(path) {
  const { GH_TOKEN, GITHUB_REPOSITORY } = process.env, url = `https://api.github.com/repos/${GITHUB_REPOSITORY}/${path}`;
  let last;
  for (let i = 0; i < 4; i++) {
    if (i) await new Promise(r => setTimeout(r, i * 3000));
    // the repository is public, so these are public reads; if the workflow token is refused for lack of a scope, ask without it
    for (const auth of [{ authorization: `Bearer ${GH_TOKEN}` }, {}]) {
      try {
        const r = await fetch(url, { headers: { accept: 'application/vnd.github+json', ...auth } });
        if (r.ok) return await r.json();
        last = `HTTP ${r.status}`; if (r.status !== 403 && r.status !== 404) break;
      } catch (e) { last = e.message; break; }
    }
  }
  throw new Error(`GitHub did not answer ${path}: ${last}`);
}

// Runs count only from this repository (a fork could print any tree) and only from the two workflows that hold the round.
const roundPassed = get => async ({ sha, tree }) => {
  const want = `Full round passed for tree ${tree}`;
  const heads = async () => (await get(`commits/${sha}/pulls?per_page=100`)).map(p => p.head.sha);
  for (const find of [async () => [sha], heads]) for (const h of await find()) {
    for (const r of (await get(`actions/runs?head_sha=${h}&per_page=100`)).workflow_runs) {
      if (!/^\.github\/workflows\/(ci|pages)\.yml(@|$)/.test(r.path)) continue;
      if ((r.head_repository?.full_name || '').toLowerCase() !== process.env.GITHUB_REPOSITORY.toLowerCase()) continue;
      const { jobs } = await get(`actions/runs/${r.id}/jobs?per_page=100`);
      if (jobs.some(j => j.conclusion === 'success' && (j.name === want || j.name === `checks / ${want}`))) return true;
    }
  }
  return false;
};

async function main(cmd) {
  const env = process.env, say = t => { console.log(t); if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, t + '\n\n'); };
  const passed = roundPassed(api);
  if (cmd === 'plan') {
    let route = 'full', why;
    try { [route, why] = await plan({ sha: env.GITHUB_SHA, ref: env.GITHUB_REF, event: env.GITHUB_EVENT_NAME, before: env.BEFORE, full: env.FULL === 'true' }, passed); }
    catch (e) { why = 'could not work it out: ' + e.message; }
    fs.appendFileSync(env.GITHUB_OUTPUT || '/dev/stdout', `route=${route}\n`);
    say(`${route === 'full' ? 'Full round of game tests first' : 'Site checks, then publish'}: ${why}.`);
  } else if (cmd === 'compose') {
    const tip = git(['rev-parse', 'HEAD']).trim();
    // PASSED: this run's own commit, when this run's own round just passed (no need to ask GitHub about it)
    const st = await state(tip, async c => c.sha === env.PASSED || passed(c));
    if (!st) throw new Error('no full round has passed, so there is no game to publish');
    compose(st);
    say(`Publishing the website of ${st.site.sha.slice(0, 8)} with the game of ${st.game.sha.slice(0, 8)}.`);
    if (st.waiting.length) console.log(`::warning::Not published yet, no full round has passed: ${st.waiting.map(c => c.sha.slice(0, 8)).join(', ')}`);
  } else throw new Error('usage: publish-plan.js plan|compose');
}

module.exports = { kind, state, plan, compose, roundPassed };
if (require.main === module) main(process.argv[2]).catch(e => { console.error('::error::' + e.message); process.exit(1); });
