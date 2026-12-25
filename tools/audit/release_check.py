#!/usr/bin/env python3
"""Release verification: is what we call done really in main, tested and deployed?

Checks (each prints PASS / WARN / FAIL; exit 1 on any FAIL):
  registry   every path, symbol and test in docs/audits/reconciliation/feature_registry.json still exists (a feature a later
             merge removed or overwrote fails here)
  unrun      every test file is run by a workflow, package.json, a runner's list, or another test file (else it rots unseen)
  claims     no doc under docs/qa or docs/audits says a finding is "Fixed in #N" / "fixed (#N)" while PR #N is still open   [needs gh]
  deploy     the last successful Pages deploy is main's head, or main moved less than --deploy-lag minutes ago            [needs gh]
  site       https://anniabreen.com/ shows main's build number                                                           [needs network]
  realm      the test realm's /api/health names the commit it runs: how far behind main is it                           [WARN only]
  queue      open PRs older than --stale-days, and open PRs whose code is already in main (pr_survival.csv)               [WARN only]

usage: python3 tools/audit/release_check.py [--offline] [--deploy-lag 60] [--stale-days 3]
--offline skips the checks that need gh or the network (registry and unrun still run).
"""
import argparse, csv, datetime as dt, glob, json, os, re, subprocess, sys, urllib.request

REPO = 'shardfall-dev/shardfall'
REALM = 'https://test.anniabreen.com'
results = []


def report(check, level, msg):
    results.append((check, level, msg))
    print(f'{level:4} {check:8} {msg}')


def sh(*a):
    r = subprocess.run(a, capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def gh(path):
    out = sh('gh', 'api', path)
    return json.loads(out) if out else None


def check_registry():
    p = 'docs/audits/reconciliation/feature_registry.json'
    if not os.path.exists(p):
        return report('registry', 'FAIL', f'{p} missing')
    feats = json.load(open(p, encoding='utf-8'))['features']
    bad = 0
    for f in feats:
        for path in f['paths'] + f['tests']:
            if not os.path.isfile(path):
                bad += 1; report('registry', 'FAIL', f"{f['id']} {f['feature'][:60]}: {path} is gone")
        for path, sym in f['symbols']:
            if os.path.isfile(path) and sym not in open(path, encoding='utf-8', errors='replace').read():
                bad += 1; report('registry', 'FAIL', f"{f['id']} {f['feature'][:60]}: {sym} no longer in {path}")
    if not bad:
        report('registry', 'PASS', f'{len(feats)} registered features: every path, symbol and test still exists')


HELPER = re.compile(r'(lib|helpers?|util|common|prelude|scenario|walker|harness|_lib|-lib|conftest|fixtures?)[\w-]*\.(py|js|ts|cjs)$')
UNRUN_OK = {  # files run by hand on purpose (keep this list short and say why)
    'tests/qa/economy-soak.py': 'long manual soak',
    'tests/mynoc-smoke/shots.py': 'screenshots for docs',
    'tests/gm-smoke/sweep.py': 'manual GM item sweep', 'tests/gm-smoke/clips.py': 'manual GM clip capture',
    'tests/e2e/live_world.ts': 'run against a live realm by hand',
    'tests/e2e/line_flow.ts': 'helper server for looking at the waiting line by hand; tests/server/waiting-line.test.ts is the check',
    'tests/mynoc-smoke/playtest.py': 'prints a playtest report and asserts nothing',
    'tests/perf/phone.py': 'phone speed measurement, not a pass or fail check',
    'tests/e2e/realm.py': 'no test of its own: the module that house_flow.py and war_flow.py import, and CI runs both',
}


def check_unrun():
    refs = ''
    for f in glob.glob('.github/workflows/*.yml') + ['package.json', 'server/package.json']:
        if os.path.exists(f): refs += open(f, encoding='utf-8').read()
    loop = re.search(r'for t in ([\w\s-]+); do', refs)
    units = set(loop.group(1).split()) if loop else set()
    tests = [p for p in glob.glob('tests/**/*', recursive=True) if re.search(r'\.(py|js|ts|cjs)$', p) and '/node_modules/' not in p]
    corpus = {p: open(p, encoding='utf-8', errors='replace').read() for p in tests}
    missing = []
    for p in tests:
        b = os.path.basename(p)
        if p in UNRUN_OK or HELPER.search(b) or p.startswith('tests/server/') or p.startswith('tests/qa/'):
            continue   # server tests run by glob through npm scripts; tests/qa holds dated campaign probes
        m = re.fullmatch(r'tests/([\w-]+)\.test\.js', p)
        if m and m.group(1) in units: continue
        if p in refs or b in refs: continue
        if any(b in txt for q, txt in corpus.items() if q != p and os.path.dirname(q) == os.path.dirname(p)):
            continue   # imported or launched by a sibling runner
        missing.append(p)
    for p in missing:
        report('unrun', 'FAIL', f'{p} is never run by CI (add it to ci.yml, a runner list, or UNRUN_OK with a reason)')
    if not missing:
        report('unrun', 'PASS', f'{len(tests)} test files: every one is run by CI or listed')


FIXED = re.compile(r'[Ff]ixed\b[^|\n]{0,40}?(?:PR\s*)?#(\d{3,4})')


def check_claims():
    open_prs = set()
    for page in range(1, 6):
        b = gh(f'repos/{REPO}/pulls?state=open&per_page=100&page={page}')
        if b is None: return report('claims', 'WARN', 'gh unavailable: skipped')
        open_prs |= {p['number'] for p in b}
        if len(b) < 100: break
    bad = []
    for f in glob.glob('docs/qa/**/*.md', recursive=True) + glob.glob('docs/audits/*.md'):
        if f.endswith('FULL_MERGE_RECONCILIATION.md'): continue
        heading = ''
        for i, line in enumerate(open(f, encoding='utf-8', errors='replace'), 1):
            if line.startswith('#'):
                heading = line.lower()
            if 'not yet in main' in line or 'open pr' in line.lower():
                continue
            nums = [int(m.group(1)) for m in FIXED.finditer(line)]
            if re.search(r'\b(fixed|done|resolved)\b', heading) and line.startswith('|'):
                nums += [int(n) for n in re.findall(r'#(\d{3,4})\b', line)]   # a table row under a "Fixed" heading
            for n in sorted(set(nums)):
                if n in open_prs:
                    bad.append(f'{f}:{i} says fixed by #{n}, which is still open')
    for b in bad[:40]:
        report('claims', 'FAIL', b)
    if len(bad) > 40: report('claims', 'FAIL', f'... and {len(bad) - 40} more')
    if not bad: report('claims', 'PASS', 'no doc calls an open PR a fix')


def check_deploy(lag):
    head = gh(f'repos/{REPO}/commits/main')
    runs = gh(f'repos/{REPO}/actions/workflows/pages.yml/runs?status=success&per_page=1')
    if not head or runs is None: return report('deploy', 'WARN', 'gh unavailable: skipped')
    sha, when = head['sha'], dt.datetime.fromisoformat(head['commit']['committer']['date'].replace('Z', '+00:00'))
    last = runs['workflow_runs'][0] if runs['workflow_runs'] else None
    if last and last['head_sha'] == sha:
        return report('deploy', 'PASS', f'site deployed from main head {sha[:9]}')
    age = (dt.datetime.now(dt.timezone.utc) - when).total_seconds() / 60
    msg = f"main {sha[:9]} is {age:.0f} min old; last good deploy {last['head_sha'][:9] if last else 'none'} at {last['updated_at'] if last else '-'}"
    report('deploy', 'FAIL' if age > lag else 'WARN', msg)


def check_site():
    builds = sorted(glob.glob('Shardfall_v*.html'))
    want = re.search(r'v([\d.]+)\.html', builds[-1]).group(1) if builds else None
    try:
        html = urllib.request.urlopen('https://anniabreen.com/', timeout=20).read().decode('utf-8', 'replace')
    except Exception as e:
        return report('site', 'WARN', f'site unreachable: {e}')
    got = set(re.findall(r'v(0\.\d+(?:\.\d+)?)', html))
    report('site', 'PASS' if want in got else 'FAIL', f'site shows {sorted(got)}; main builds v{want}')


def check_realm():
    try:
        h = json.load(urllib.request.urlopen(urllib.request.Request(REALM + '/api/health', headers={'User-Agent': 'release-check'}), timeout=20))
    except Exception as e:
        return report('realm', 'WARN', f'{REALM} unreachable: {e}')
    commit = h.get('commit')
    if not commit or not re.fullmatch(r'[0-9a-f]{7,40}', commit):
        return report('realm', 'WARN', f'{REALM} does not name its commit yet (it runs a server from before FMR-010, or a build without GIT_COMMIT)')
    c = gh(f'repos/{REPO}/compare/{commit}...main')
    if c is None: return report('realm', 'WARN', f'realm runs {commit[:9]} (build {h.get("build")}); gh cannot compare it with main')
    n = c['ahead_by']
    report('realm', 'WARN' if n else 'PASS', f'realm runs {commit[:9]} (build {h.get("build")}), {n} commits behind main')


def check_queue(stale_days):
    p = 'docs/audits/reconciliation/pr_survival.csv'
    if os.path.exists(p):
        for r in csv.DictReader(open(p, encoding='utf-8')):
            if r['class'] == 'OPEN_ALREADY_IN_MAIN':
                report('queue', 'WARN', f"#{r['pr']} is open but its code is in main ({r['survival']}): close it — {r['title'][:60]}")
    b = gh(f'repos/{REPO}/pulls?state=open&per_page=100')
    if b is None: return
    now = dt.datetime.now(dt.timezone.utc)
    for pr in b:
        age = (now - dt.datetime.fromisoformat(pr['created_at'].replace('Z', '+00:00'))).days
        if age >= stale_days:
            report('queue', 'WARN', f"#{pr['number']} open {age} days ({','.join(l['name'] for l in pr['labels'])}): {pr['title'][:70]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--offline', action='store_true')
    ap.add_argument('--deploy-lag', type=int, default=60)
    ap.add_argument('--stale-days', type=int, default=3)
    a = ap.parse_args()
    check_registry(); check_unrun()
    if not a.offline:
        check_claims(); check_deploy(a.deploy_lag); check_site(); check_realm(); check_queue(a.stale_days)
    fails = sum(1 for r in results if r[1] == 'FAIL')
    print(f'\n{fails} FAIL, {sum(1 for r in results if r[1] == "WARN")} WARN')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
