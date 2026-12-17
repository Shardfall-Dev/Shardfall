#!/usr/bin/env bash
# Read-only look at a hosted realm (launch masterplan PL-01, .github/workflows/ops-probe.yml).
#   server/deploy/ops-probe.sh probe OUT_DIR
# Needs FLY_API_TOKEN and flyctl; FLY_APP (else the app named in fly.<TARGET>.toml). Writes OUT_DIR/probe-*.json|txt.
# Prints only aggregates: machine size/state, health, readiness, the metrics snapshot (no player data), Fly CPU/memory series.
set -euo pipefail
cmd="${1:-probe}"; out="${2:-reports}"; mkdir -p "$out"
target="${TARGET:-staging}"
app="${FLY_APP:-$(sed -n 's/^app *= *"\(.*\)".*/\1/p' "$(dirname "$0")/fly.$target.toml")}"
[ "$cmd" = probe ] || { echo "usage: ops-probe.sh probe OUT_DIR" >&2; exit 2; }
echo "== app $app ($target)"

flyctl status -a "$app" --json > "$out/probe-status.json" || true
jq -r '"org: \(.Organization.Slug // "?")  version: \(.Version // "?")  deployed: \(.Deployed // "?")"' "$out/probe-status.json" || true
flyctl machine list -a "$app" --json > "$out/probe-machines.json" || true
jq -r '.[] | "machine \(.id) \(.state) region=\(.region) cpu=\(.config.guest.cpu_kind)x\(.config.guest.cpus) mem=\(.config.guest.memory_mb)MB image=\(.image_ref.tag // "?") updated=\(.updated_at)"' "$out/probe-machines.json" || true
org="${FLY_ORG:-$(jq -r '.Organization.Slug // "personal"' "$out/probe-status.json" 2>/dev/null || echo personal)}"

# inside the Machine: the realm's own endpoints on localhost (the image has node, not curl)
js='const t=process.env.METRICS_TOKEN,h=t?{authorization:"Bearer "+t}:{};(async()=>{for(const p of ["/api/health","/api/ready","/api/metrics"]){const r=await fetch("http://127.0.0.1:"+(process.env.PORT||8787)+p,{headers:h});console.log(JSON.stringify({path:p,status:r.status,body:await r.json().catch(()=>null)}))}})()'
flyctl ssh console -a "$app" -C "node -e '$js'" > "$out/probe-endpoints.jsonl" 2> "$out/probe-ssh.err" || echo "ssh probe failed: $(tail -3 "$out/probe-ssh.err")"
jq -c 'if .path=="/api/metrics" then {path,status,keys:(.body|keys? // [])} else . end' "$out/probe-endpoints.jsonl" 2>/dev/null || cat "$out/probe-endpoints.jsonl"

# Fly's managed Prometheus: CPU (by mode), the shared-CPU quota balance and throttling, memory; last 24 h at 5 min steps
auth="$FLY_API_TOKEN"; case "$auth" in FlyV1*) ;; *) auth="Bearer $auth";; esac
end=$(date +%s); start=$((end - 86400))
q() {  # name, promql
  curl -sS -G "https://api.fly.io/prometheus/$org/api/v1/query_range" -H "Authorization: $auth" \
    --data-urlencode "query=$2" --data-urlencode "start=$start" --data-urlencode "end=$end" --data-urlencode "step=300" > "$out/prom-$1.json" || true
  jq -r --arg n "$1" '.data.result[]? | "\($n) \(.metric|del(.app,.region,.host)|tostring): n=\(.values|length) min=\([.values[][1]|tonumber]|min) avg=\(([.values[][1]|tonumber]|add)/(.values|length)) max=\([.values[][1]|tonumber]|max) last=\(.values[-1][1])"' "$out/prom-$1.json" 2>/dev/null || head -c 300 "$out/prom-$1.json"
}
q cpu_busy   "sum by (instance)(rate(fly_instance_cpu{app=\"$app\",mode!=\"idle\"}[5m]))"
q cpu_steal  "sum by (instance)(rate(fly_instance_cpu{app=\"$app\",mode=\"steal\"}[5m]))"
q cpu_balance "fly_instance_cpu_balance{app=\"$app\"}"
q cpu_baseline "fly_instance_cpu_baseline{app=\"$app\"}"
q cpu_throttle "rate(fly_instance_cpu_throttle{app=\"$app\"}[5m])"
q mem_avail_mb "fly_instance_memory_mem_available{app=\"$app\"}/1048576"
q net_tx_kbs "sum by (instance)(rate(fly_instance_net_sent_bytes{app=\"$app\"}[5m]))/1024"
