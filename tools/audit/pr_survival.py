#!/usr/bin/env python3
"""PR survival report: how much of each pull request's added code is in main today.

Why: squash merges, merge trains and automerge close PRs without a merge commit, and later work can overwrite
earlier work. `git branch --merged` and the PR's "merged" flag can't tell whether a PR's code is really in main.
This tool compares the lines each PR added with the current text of the same files on the target ref.

How it works, per PR:
  1. The PR head is fetched as refs/pr/<n> (run with --fetch once, or `git fetch origin '+refs/pull/*/head:refs/pr/*'`).
  2. Its own work is the diff from where it left main to its head. When the head is already an ancestor of main
     (merged with a merge commit), the base is the main commit just before the merge point.
  3. Every significant added line (14+ chars, not punctuation only) in code files is looked up in the same file on
     the target ref. survival = lines still present / lines added.

Classes (column `class`):
  IN_MAIN                merged, >= 80 % of its code lines are in main
  IN_MAIN_EVOLVED        merged, < 80 %: later work rewrote it; inspect when a feature seems missing
  LANDED_VIA_OTHER_PR    closed unmerged, >= 85 %: it reached main through a train or a replacement PR
  NOT_IN_MAIN            closed unmerged, < 85 %: superseded or lost; inspect
  OPEN_ALREADY_IN_MAIN   open, >= 85 %: close it
  OPEN_PARTLY_IN_MAIN    open, 40-85 %
  OPEN_UNMERGED          open, < 40 %: the work is only on its branch
  NO_SIGNAL              nothing measurable (docs or art only)

The number is a signal, not a verdict: renamed or reformatted lines count as missing. Read the PR before calling it lost.

usage: python3 tools/audit/pr_survival.py [--fetch] [--ref origin/main] [--out docs/audits/reconciliation/pr_survival.csv]
Needs git and the gh CLI (for the PR list).
"""
import argparse, csv, json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

CODE = re.compile(r'^(src|shared|server/src|server/data|tools|tests|site|\.github)/.*\.(js|ts|py|cjs|mjs|json|html|css|yml|sh)$')
SKIP = re.compile(r'(^Shardfall_v[\d.]+\.html$|-art\.js$|catalogue\.json$|manifest\.json$|summary\.json$|qa\.json$|release\.json$'
                  r'|^server/data/(world|economy|population|resources)\.json$|^site/wiki/|^docs/crafting/manifests/)')


def git(*a):
    return subprocess.run(['git', *a], capture_output=True).stdout.decode('utf-8', 'replace')


def prs(repo):
    out, page = [], 1
    while True:
        r = subprocess.run(['gh', 'api', f'repos/{repo}/pulls?state=all&per_page=100&page={page}'], capture_output=True)
        batch = json.loads(r.stdout or b'[]')
        out += batch
        if len(batch) < 100:
            return out
        page += 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', default='shardfall-dev/shardfall')
    ap.add_argument('--ref', default='origin/main')
    ap.add_argument('--fetch', action='store_true')
    ap.add_argument('--out', default='docs/audits/reconciliation/pr_survival.csv')
    a = ap.parse_args()
    if a.fetch:
        subprocess.run(['git', 'fetch', '-q', 'origin', '+refs/pull/*/head:refs/pr/*'], check=False)
    if git('rev-parse', '--is-shallow-repository').strip() == 'true':
        sys.exit('shallow clone: run `git fetch --unshallow origin main` first (merge bases are wrong otherwise)')
    files_on_ref = set(git('ls-tree', '-r', '--name-only', a.ref).split('\n'))
    cache = {}

    def lines_of(f):
        if f not in cache:
            cache[f] = set(l.strip() for l in git('show', f'{a.ref}:{f}').split('\n')) if f in files_on_ref else None
        return cache[f]

    def one(p):
        n, ref = p['number'], f'refs/pr/{p["number"]}'
        head = git('rev-parse', '-q', '--verify', ref).strip()
        if not head:
            return p, None, None
        mb = git('merge-base', ref, a.ref).strip()
        if mb == head:   # merged with a merge commit: diff from main just before the merge point
            anc = git('rev-list', '--ancestry-path', '--first-parent', f'{head}..{a.ref}').split()
            if anc:
                mb = git('merge-base', head, anc[-1] + '^1').strip() or mb
        cur, added, present = None, 0, 0
        for line in git('diff', '-U0', '--no-renames', '--no-color', mb, ref).split('\n'):
            if line.startswith('+++ '):
                cur = line[6:] if line.startswith('+++ b/') else None
                if cur and (not CODE.match(cur) or SKIP.search(cur)):
                    cur = None
            elif cur and line.startswith('+') and not line.startswith('+++'):
                s = line[1:].strip()
                if len(s) < 14 or re.fullmatch(r'[\W_]+', s):
                    continue
                added += 1
                ml = lines_of(cur)
                present += bool(ml is not None and s in ml)
        return p, added, present

    rows = []
    with ThreadPoolExecutor(6) as ex:
        for p, added, present in ex.map(one, prs(a.repo)):
            st = 'merged' if p.get('merged_at') else p['state']
            ratio = present / added if added and added >= 5 else None
            if ratio is None: cls = 'NO_SIGNAL'
            elif st == 'merged': cls = 'IN_MAIN' if ratio >= .8 else 'IN_MAIN_EVOLVED'
            elif st == 'closed': cls = 'LANDED_VIA_OTHER_PR' if ratio >= .85 else 'NOT_IN_MAIN'
            else: cls = 'OPEN_ALREADY_IN_MAIN' if ratio >= .85 else 'OPEN_PARTLY_IN_MAIN' if ratio >= .4 else 'OPEN_UNMERGED'
            rows.append([p['number'], st, '|'.join(l['name'] for l in p['labels']), p['head']['ref'], present, added,
                         '' if ratio is None else f'{ratio:.2f}', cls, p['title']])
    rows.sort(key=lambda r: r[0])
    with open(a.out, 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['pr', 'state', 'labels', 'branch', 'code_lines_in_main', 'code_lines_added', 'survival', 'class', 'title'])
        w.writerows(rows)
    from collections import Counter
    print(a.out, dict(Counter(r[7] for r in rows)))


if __name__ == '__main__':
    main()
