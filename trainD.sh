#!/bin/sh
cd /home/user/m777
C="-c user.name=claude -c user.email=noreply@anthropic.com"
git checkout -q -B traind f597c5b8de8e || exit 1
echo "base $(git rev-parse --short HEAD)"
resolve() {
  U=$(git diff --name-only --diff-filter=U)
  for f in $U; do
    case "$f" in
      README.md) python3 mergeone.py ;;
      .env.example) python3 envresolve.py ;;
      Shardfall_v*.html|server/data/release.json) git checkout --ours -- "$f" ;;
      *) return 1 ;;
    esac
    git add "$f"
  done
  git $C commit -q --no-edit
}
do_merge() {
  git $C merge --no-edit "$2" >/tmp/td.out 2>&1
  if [ $? -eq 0 ]; then echo "OK   $1 clean"; return; fi
  U=$(git diff --name-only --diff-filter=U | tr '\n' ' ')
  if resolve; then echo "OK   $1 resolved: $U"; else echo "SKIP $1 real conflict: $U"; git merge --abort; fi
}
do_merge "#825 named cloaks" 6de9604ec6d406a5b4cfd187d8fe91d1d9e355de
do_merge "59e5491 rare finds" 59e5491
do_merge "#806 rare finds plan" 4352a96731c7159efb2115ba7793809f92365918
echo "DONE $(git rev-parse --short HEAD)"
