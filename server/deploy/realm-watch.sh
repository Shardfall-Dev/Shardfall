#!/usr/bin/env bash
# Launch PL-03-01, run by .github/workflows/realm-watch.yml. Checks each realm in WATCH_REALMS and keeps one open issue
# (label realm-alert) per unwell realm. Prints only public facts. Exit 0 unless the script itself fails.
set -uo pipefail
RUN_URL="${GITHUB_SERVER_URL:-https://github.com}/${GH_REPO:-}/actions/runs/${GITHUB_RUN_ID:-0}"
gh label create realm-alert --color B60205 --description "Hosted realm unwell (realm-watch.yml)" >/dev/null 2>&1 || true

notify() {  # text
  [ -n "${OPS_ALERT_WEBHOOK:-}" ] || return 0
  jq -nc --arg c "$1" '{content:$c}' | curl -sS -m 10 -H 'content-type: application/json' -d @- "$OPS_ALERT_WEBHOOK" >/dev/null || true
}

code=000; body=''
get() {  # url → $body and $code (not in a subshell, so both survive); 3 tries
  local i; for i in 1 2 3; do
    : > /tmp/body; code=$(curl -sS -m 10 -o /tmp/body -w '%{http_code}' "$1" 2>/dev/null) || code=000
    [ "$code" = 200 ] && break; sleep 5
  done; body="$(cat /tmp/body 2>/dev/null || true)"
}

prom() {  # promql → last value of the first series (empty if none)
  local auth="$FLY_WATCH_TOKEN"; case "$auth" in FlyV1*) ;; *) auth="Bearer $auth";; esac
  curl -sS -m 15 -G "https://api.fly.io/prometheus/$FLY_ORG/api/v1/query" -H "Authorization: $auth" --data-urlencode "query=$1" \
    | jq -r '.data.result[0].value[1] // empty' 2>/dev/null
}

IFS=',' read -ra realms <<< "$WATCH_REALMS"
for entry in "${realms[@]}"; do
  name="${entry%%=*}"; url="${entry#*=}"; problems=()
  get "$url/api/health"; health="$body"; hcode=$code
  if [ "$hcode" != 200 ]; then problems+=("/api/health answered $hcode: $(echo "$health" | head -c 200)"); fi
  get "$url/api/ready"; ready="$body"; rcode=$code
  if [ "$rcode" != 200 ]; then problems+=("/api/ready answered $rcode: $(echo "$ready" | jq -c '{db,auth,saving}' 2>/dev/null | head -c 200)"); fi
  errs=$(echo "$health" | jq -r '.errors // 0' 2>/dev/null || echo 0)
  players=$(echo "$ready" | jq -r '.realtime.inWorld // "?"' 2>/dev/null || echo '?')
  line="$name: health $hcode, ready $rcode, world errors $errs, in world $players"
  if [ -n "${FLY_WATCH_TOKEN:-}" ]; then
    bal=$(prom "min(fly_instance_cpu_balance{app=\"$name\"})"); thr=$(prom "sum(rate(fly_instance_cpu_throttle{app=\"$name\"}[5m]))")
    avail=$(prom "min(fly_instance_memory_mem_available{app=\"$name\"}/fly_instance_memory_mem_total{app=\"$name\"})")
    line="$line, cpu balance ${bal:-?}, throttle ${thr:-?}, memory free ${avail:-?}"
    if [ -n "$thr" ] && awk "BEGIN{exit !($thr > 0)}"; then problems+=("Fly is throttling the CPU (quota balance ${bal:-?}): the world tick slows down. See docs/launch/RISK_REGISTER.md LR-01."); fi
    if [ -n "$avail" ] && awk "BEGIN{exit !($avail < 0.10)}"; then problems+=("memory nearly full: $(awk "BEGIN{printf \"%.0f\", $avail*100}") % free"); fi
  fi
  echo "$line"
  title="Realm alert: $name"
  open=$(gh issue list --label realm-alert --state open --search "in:title \"$title\"" --json number,title --jq ".[] | select(.title==\"$title\") | .number" 2>/dev/null | head -1)
  if [ ${#problems[@]} -gt 0 ]; then
    body="$(printf -- '- %s\n' "${problems[@]}")"$'\n\n'"$line"$'\n\n'"Run: $RUN_URL. Runbooks: docs/server/RUNBOOKS.md."
    if [ -z "$open" ]; then
      gh issue create --label realm-alert --title "$title" --body "$body" >/dev/null && notify "🔴 $title"$'\n'"$(printf -- '- %s\n' "${problems[@]}")"$'\n'"$RUN_URL"
    fi
    echo "  UNWELL: ${problems[*]}"
  elif [ -n "$open" ]; then
    gh issue close "$open" --comment "Well again: $line ($RUN_URL)" >/dev/null && notify "🟢 $name is well again"
  fi
done
