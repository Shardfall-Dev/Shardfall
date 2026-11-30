#!/bin/bash
# Pick the oldest open pull request that may be merged now. Prints its number, head SHA and labels to $GITHUB_OUTPUT
# (number is empty when nothing is ready). Needs GH_TOKEN and GITHUB_REPOSITORY.
# A pull request is eligible when ALL of these hold (see docs/AUTOMERGE.md):
#   - it targets main, is not a draft, and its branch lives in THIS repository (fork pull requests are never merged);
#   - its author is the owner or a collaborator, and it carries no `hold` label;
#   - it has the `automerge` label or its branch starts with `claude/`;
#   - it changes nothing under .github/ (the workflow token cannot publish workflow changes: the owner or the merge queue merges those);
#   - every check run on its head commit has finished green (skipped counts as green) and the `build` and `server` checks exist;
#   - it has not already failed at merge time for this exact head commit.
set -uo pipefail
out="${GITHUB_OUTPUT:-/dev/stdout}"; repo="$GITHUB_REPOSITORY"
prs=$(gh api "repos/$repo/pulls?state=open&base=main&per_page=100&sort=created&direction=asc") || { echo "number=" >> "$out"; exit 0; }
while read -r pr; do
  n=$(jq -r .number <<<"$pr"); sha=$(jq -r .sha <<<"$pr"); labels=$(jq -r .labels <<<"$pr"); title=$(jq -r .title <<<"$pr" | tr -d "\r\n")
  why() { echo "skip #$n: $1" >&2; }
  if gh api "repos/$repo/pulls/$n/files" --paginate --jq '.[].filename' | grep -q '^\.github/'; then why "changes .github/ (merged by the owner or the merge queue)"; continue; fi
  if gh api "repos/$repo/issues/$n/comments" --paginate --jq '.[].body' | grep -q "automerge-failed:$sha"; then why "already failed at merge time for $sha (push a fix to retry)"; continue; fi
  runs=$(gh api "repos/$repo/commits/$sha/check-runs?per_page=100" --paginate --jq '.check_runs[] | [.name, .status, (.conclusion // "")] | @tsv')
  [ -n "$runs" ] || { why "no checks yet"; continue; }
  if echo "$runs" | awk -F'\t' '$2 != "completed" || ($3 != "success" && $3 != "skipped" && $3 != "neutral")' | grep -q .; then why "checks not green yet"; continue; fi
  echo "$runs" | cut -f1 | grep -qx build  || { why "no build check"; continue; }
  echo "$runs" | cut -f1 | grep -qx server || { why "no server check"; continue; }
  echo "pick #$n ($sha)" >&2
  { echo "number=$n"; echo "sha=$sha"; echo "labels=$labels"; echo "title=$title"; } >> "$out"
  exit 0
done < <(echo "$prs" | jq -c --arg repo "$repo" '.[]
  | select(.draft == false and .head.repo.full_name == $repo)
  | select(.author_association == "OWNER" or .author_association == "MEMBER" or .author_association == "COLLABORATOR")
  | select([.labels[].name] | index("hold") | not)
  | select(([.labels[].name] | index("automerge")) or (.head.ref | startswith("claude/")))
  | {number, sha: .head.sha, title, labels: ([.labels[].name] | join(","))}')
echo "number=" >> "$out"
