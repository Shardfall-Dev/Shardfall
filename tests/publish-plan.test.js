// usage: node tests/publish-plan.test.js  — the publishing rules (.github/scripts/publish-plan.js) on a small throwaway repository
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const P = require('../.github/scripts/publish-plan.js');
let fails = 0; const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `${JSON.stringify(a)} != ${JSON.stringify(b)}`); };

for (const [f, k] of [['site/content/pages/faq.md', 'site'], ['site/media/reel/beta.mp4', 'site'], ['tools/site/build_site.js', 'site'], ['tests/check-site.py', 'site'], ['docs/website/FEATURE_STATUS.md', 'site'],
  ['README.md', 'docs'], ['docs/archive/x/a.webp', 'docs'], ['marketing/discord/a.jpg', 'docs'], ['docs/crafting/manifests/items.json', 'game'],
  ['tools/site/lock_game.js', 'game'], ['tools/wiki/build_wiki.js', 'game'], ['src/game.js', 'game'], ['.github/workflows/pages.yml', 'game'], ['Shardfall_v0.1.html', 'game'], ['tests/ui-smoke/run.py', 'game'], ['brand-new-thing', 'game']]) eq(P.kind(f), k, `${f} is ${k}`);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-')); process.chdir(dir);
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
git('init', '-q', '-b', 'main'); git('config', 'user.name', 't'); git('config', 'user.email', 't@example.test'); git('config', 'commit.gpgsign', 'false');
const commit = files => { for (const [f, t] of Object.entries(files)) { if (t === null) fs.rmSync(f); else { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); } } git('add', '-A'); git('commit', '-q', '-m', 'c'); return git('rev-parse', 'HEAD'); };
const ok = new Set(), passed = async c => ok.has(c.sha);
const route = async (sha, before, o = {}) => (await P.plan({ sha, before, ref: 'refs/heads/main', event: 'push', ...o }, passed))[0];
const pair = async tip => { const s = await P.state(tip, passed); return s && [s.site.sha, s.game.sha]; };

(async () => {
  const A = commit({ 'src/game.js': '1', 'Shardfall_v0.1.html': 'one', 'site/a.md': '1', 'README.md': 'x' });
  eq(await route(A, ''), 'full', 'nothing has passed yet: full'); ok.add(A);
  eq(await route(A, ''), 'publish', 'the same tree again: no second round');
  const B = commit({ 'site/a.md': '2' });
  eq([await route(B, A), await route(B, '', { event: 'workflow_dispatch' })], ['publish', 'publish'], 'website only: publish, by push or from the merge queue');
  eq([await route(B, A, { full: true }), await route(B, A, { ref: 'refs/heads/x' })], ['full', 'full'], 'asked for a full round, or not main: full');
  const C = commit({ 'src/game.js': '2', 'Shardfall_v0.1.html': null, 'Shardfall_v0.2.html': 'two', 'src/new file.js': 'n' });
  eq(await route(C, B), 'full', 'game change: full');
  const D = commit({ 'site/a.md': '3', 'README.md': 'y' });
  eq([await route(D, C), await pair(D)], ['publish', [D, A]], 'website change over a game that has not passed: new website, old game');
  eq([await route(D, B), await route(D, '0'.repeat(40)), await route(D, '')], ['full', 'full', 'full'], 'game and website pushed together, or an unknown push: full');
  P.compose(await P.state(D, passed));
  eq([fs.readFileSync('site/a.md', 'utf8'), fs.readFileSync('src/game.js', 'utf8'), fs.existsSync('Shardfall_v0.2.html'), fs.readFileSync('Shardfall_v0.1.html', 'utf8'), fs.existsSync('src/new file.js')], ['3', '1', false, 'one', false], 'the published tree: newest website, exactly the game that passed');
  git('checkout', '-q', '-f', 'main');
  const E = commit({ 'src/game.js': '3', 'site/a.md': '4' }), F = commit({ 'site/a.md': '5' });
  eq([await route(E, D), await route(F, E), await pair(F)], ['full', 'full', [D, A]], 'website pages that came with an unpassed game wait for it');
  ok.add(C); eq(await pair(F), [D, C], 'an older round that finishes late publishes its game and never an older website');
  ok.add(E); eq([await pair(F), await route(F, E)], [[F, E], 'publish'], 'once that game passes everything is published');
  P.compose(await P.state(F, passed)); eq(git('write-tree'), git('rev-parse', F + '^{tree}'), 'nothing waiting: the published tree is main itself');

  process.env.GITHUB_REPOSITORY = 'Own/Repo';
  const run = (id, o = {}) => ({ id, path: '.github/workflows/ci.yml', head_repository: { full_name: 'Own/Repo' }, ...o });
  const world = (runs, jobs) => P.roundPassed(async p => p.startsWith('commits/') ? [{ head: { sha: 'head' } }] : p.includes('/jobs') ? { jobs } : { workflow_runs: p.includes('head_sha=head') ? runs : [] })({ sha: 'merge', tree: 'T' });
  const receipt = [{ name: 'Full round passed for tree T', conclusion: 'success' }];
  eq(await world([run(1)], receipt), true, 'a pull request round of the same tree counts');
  eq(await world([run(1)], [{ name: 'checks / Full round passed for tree T', conclusion: 'success' }]), true, 'so does an earlier publish round');
  eq([await world([run(1)], [{ name: 'Full round passed for tree U', conclusion: 'success' }]), await world([run(1)], [{ name: receipt[0].name, conclusion: 'skipped' }]), await world([run(1, { head_repository: { full_name: 'fork/Repo' } })], receipt), await world([run(1, { path: '.github/workflows/other.yml' })], receipt), await world([run(1)], [{ name: 'build', conclusion: 'success' }])],
    [false, false, false, false, false], 'another tree, a skipped receipt, a fork, another workflow and a round without a receipt do not count');
  const boom = async () => { throw new Error('down'); };
  eq(await P.plan({ sha: F, before: E, ref: 'refs/heads/main', event: 'push' }, boom).then(() => 'guessed', () => 'threw'), 'threw', 'GitHub not answering is never taken as passed');
  process.chdir(os.tmpdir()); fs.rmSync(dir, { recursive: true, force: true });
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
