#!/bin/sh
cd /home/user/m777
C="-c user.name=claude -c user.email=noreply@anthropic.com"
git checkout -q -B trainc 7d54005 || exit 1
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
do_merge() {  # $1 label, $2 ref
  git $C merge --no-edit "$2" >/tmp/tc.out 2>&1
  if [ $? -eq 0 ]; then echo "OK   $1 clean"; return; fi
  U=$(git diff --name-only --diff-filter=U | tr '\n' ' ')
  if resolve; then echo "OK   $1 resolved: $U"; else echo "SKIP $1 real conflict: $U"; git merge --abort; fi
}
do_merge "w02vmd(#828 round2)" origin/claude/project-thread-w02vmd
do_merge "#811" origin/claude/project-thread-f9skyd-ops2
do_merge "#805" origin/claude/project-thread-rysm9n
do_merge "#830" origin/claude/road-aftermath
do_merge "#816" origin/claude/project-thread-1lo876
do_merge "#810" origin/claude/camp-art
do_merge "#817" origin/claude/reels-pvp-deed-endgame
do_merge "#829" origin/claude/project-thread-rzg6v2-backup
do_merge "#832" origin/claude/project-thread-rzg6v2-busy-hunting
do_merge "#833" origin/claude/wounded-traveller
do_merge "#831" origin/claude/project-thread-rzg6v2-smaller-log
do_merge "f95aa9c serpent test" origin/claude/deepsea-test-serpent
do_merge "4d7b2940 magebots" origin/claude/project-thread-f9skyd-magebots
do_merge "5621b78 wild camps" origin/claude/wild-camps-new-realm
echo "DONE $(git rev-parse --short HEAD)"
