#!/bin/bash
# Is this pull request more than documentation? Writes code=true or code=false to $GITHUB_OUTPUT.
# Docs-only means every changed file is a Markdown file, an image or text file under docs/, or a Claude skill or agent
# file. Anything else (code, assets, tests, tools, workflows, and JSON or TSV under docs/ that tests read) counts as code.
# Used by ci.yml and server.yml: a docs-only pull request skips the heavy jobs, which GitHub reports as "skipped", and a
# skipped job satisfies a required check. Pushes, manual runs and the Pages deploy always run everything.
# Needs the pull request's merge commit with its first parent (actions/checkout with fetch-depth: 2).
set -u
out="${GITHUB_OUTPUT:-/dev/stdout}"
if [ "${GITHUB_EVENT_NAME:-}" != pull_request ]; then echo "code=true" >> "$out"; echo "not a pull request: run everything"; exit 0; fi
files=$(git diff --name-only HEAD^1 HEAD 2>/dev/null) || files=""
if [ -z "$files" ]; then echo "code=true" >> "$out"; echo "could not list the changed files: run everything"; exit 0; fi
other=$(printf '%s\n' "$files" | grep -Ev '^(.*\.md|docs/.*\.(md|txt|png|jpe?g|gif|svg)|\.claude/(skills|agents)/.*|LICENSE)$' || true)
if [ -z "$other" ]; then echo "code=false" >> "$out"; echo "docs only, heavy jobs skipped:"; printf '%s\n' "$files" | head -20
else echo "code=true" >> "$out"; echo "code changed, e.g.:"; printf '%s\n' "$other" | head -10; fi
