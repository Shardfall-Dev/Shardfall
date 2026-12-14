#!/bin/bash
# Merge pull request $1 into a copy of main, give it its version number, rebuild, run the fast checks and leave ONE new
# commit on local branch `queue`, ready to push. Runs with no token in its environment, because it runs the pull request's code.
# Usage: automerge-build.sh <number> <head sha> <comma separated labels>
# Exit 0 = commit ready; non-zero = not merged (the log says why; the workflow comments it on the pull request).
set -euo pipefail
N="$1"; SHA="$2"; LABELS=",${3:-},"
OUT="${GITHUB_OUTPUT:-/dev/null}"
git config user.name "shardfall-automerge[bot]"; git config user.email "automerge@users.noreply.github.com"
git fetch -q origin main "refs/pull/$N/head:pr-$N"
[ "$(git rev-parse "pr-$N")" = "$SHA" ] || { echo "The pull request moved after its checks (head is now $(git rev-parse --short "pr-$N")). It will be picked up again."; exit 3; }
git checkout -q -B queue origin/main

# --- merge main + the pull request; only generated files may conflict, and they are rebuilt below
if ! git merge --no-ff --no-commit "pr-$N" >/dev/null 2>&1; then
  conflicts=$(git diff --name-only --diff-filter=U)
  bad=$(printf '%s\n' "$conflicts" | grep -Ev '^(Shardfall_v[0-9.]+\.html|server/data/.*)$' || true)
  if [ -n "$bad" ]; then
    echo "Merge conflict with main in files a machine cannot resolve:"; printf '  %s\n' $bad
    echo "Merge main into this branch (git merge origin/main), fix these files, push, and the queue tries again."; exit 4
  fi
  for f in $conflicts; do git checkout --ours -- "$f" 2>/dev/null || git rm -qf -- "$f"; git add -A -- "$f" 2>/dev/null || true; done
fi

# --- version: chosen here, not by the builder
cur=$(git ls-tree --name-only origin/main | grep -E '^Shardfall_v[0-9.]+\.html$' | sed -E 's/^Shardfall_v(.*)\.html$/\1/' | sort -V | tail -1)
prv=$(ls Shardfall_v*.html 2>/dev/null | grep -v _offline | sed -E 's/^Shardfall_v(.*)\.html$/\1/' | sort -V | tail -1 || true)
changed=$(git diff --cached --name-only origin/main)
bump=no
if printf '%s\n' "$changed" | grep -Eq '^(src/|shared/|assets/|server/|build\.sh$)'; then bump=yes; fi
[ "$prv" != "$cur" ] && [ -n "$prv" ] && bump=yes   # a pull request that carries its own number gets a fresh one
case "$LABELS" in *,bump,*|*,patch,*) bump=yes;; esac
case "$LABELS" in *,no-bump,*) bump=no;; esac
new="$cur"
if [ "$bump" = yes ]; then
  IFS=. read -r a b c <<<"$cur"
  case "$LABELS" in *,patch,*) new="$a.$b.$(( ${c:-0} + 1 ))";; *) new="$a.$(( b + 1 ))";; esac
fi
echo "main is v$cur, the pull request carries v${prv:-none}, bump=$bump, building v$new"

if [ "$bump" = yes ]; then
  git rm -qf --ignore-unmatch -- Shardfall_v*.html
  sed -i -E "s#<title>(Shardfall|Anniabreen Online) v[0-9.]+</title>#<title>Anniabreen Online v$new</title>#" src/head.html
  for v in "$cur" "${prv:-$cur}"; do
    re=$(printf '%s' "$v" | sed 's/\./\\./g')
    { git grep -lE "Shardfall_v$re\.html|build\.sh $re( |\`|$)" -- README.md tests tools || true; } | while read -r f; do
      sed -i -E "s/Shardfall_v$re\.html/Shardfall_v$new.html/g; s/build\.sh $re( |\`|$)/build.sh $new\1/g" "$f"
    done
  done
  sed -i -E "s/^## vNEXT( —| -|:)/## v$new\1/" README.md
  if [ -n "${prv:-}" ] && [ "$prv" != "$cur" ]; then pre=$(printf '%s' "$prv" | sed 's/\./\\./g'); sed -i -E "s/^## v$pre( —| -|:)/## v$new\1/" README.md; fi
fi
git rm -qf --ignore-unmatch -- Shardfall_v*.html 2>/dev/null || true
rm -f Shardfall_v*.html
./build.sh "$new"
node tools/release-manifest.js   # MP-01-02: the release manifest names the new build id (generated, never hand-edited)
git add -u; git add Shardfall_v"$new".html server/data/release.json

# --- fast checks (the browser suites already passed on the pull request itself; the Pages deploy runs everything again on main)
GAME="Shardfall_v$new.html"
python3 tests/check-build.py "$GAME"
node tools/wiki/build_wiki.js "${RUNNER_TEMP:-/tmp}/wiki-queue" >/dev/null
suites=$(sed -n 's/.*for t in \(.*\); do$/\1/p' .github/workflows/ci.yml | head -1)
for t in $suites; do echo "::group::$t"; node "tests/$t.test.js" "$GAME"; echo "::endgroup::"; done
python3 tools/bestiary/build_catalogue.py --check
if printf '%s\n' "$changed" | grep -Eq '^(src/|shared/|server/|build\.sh$|tools/export-world\.py$)'; then
  pip install -q playwright
  EXPORT_CHECK_BUILD=1 python3 tools/export-world.py --check "$GAME" || { python3 tools/export-world.py "$GAME" && python3 tools/export-world.py --check "$GAME"; }
  node tools/release-manifest.js   # the world / content hashes may have moved
  git add -u server/data; git add server/data
fi
node tools/release-manifest.js --check
if printf '%s\n' "$changed" | grep -Eq '^(server/|shared/|tests/server/|package(-lock)?\.json$)'; then
  npm ci --no-audit --no-fund --silent && npm run typecheck && npm run test:unit
fi

# --- one commit, named like the existing history
title="${PR_TITLE:-PR #$N}"
base=$(printf '%s' "$title" | sed -E 's/^[vV][0-9]+(\.[0-9]+)*(: *| *— *| *- *)?//')
if [ "$bump" = yes ]; then msg="v$new: $base (#$N)"; else msg="$base (#$N)"; fi
git add -u   # the version edits above
git commit -q -m "$msg" -m "Merged by the automerge queue after CI was green. Version chosen at merge time: v$new (main was v$cur)."
deploy=no; printf '%s\n' "$changed" | grep -Ev '^(.*\.md|docs/.*\.(md|txt|png|jpe?g|gif|svg)|\.claude/(skills|agents)/.*|LICENSE)$' | grep -q . && deploy=yes
{ echo "version=$new"; echo "bump=$bump"; echo "deploy=$deploy"; echo "message=$msg"; } >> "$OUT"
git log --oneline -2
