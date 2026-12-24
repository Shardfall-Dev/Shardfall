#!/usr/bin/env bash
# One command per step for the Shardfall server on Fly.io (docs/server/LAUNCH.md). Run from anywhere; it works in the repo root.
#
#   server/deploy/deploy.sh secrets <staging|production> [file]   check server/deploy/.env.<env> and stage it as the app's secrets
#   server/deploy/deploy.sh check   <staging|production>          preflight: flyctl, the app, its secrets, one Machine at most
#   server/deploy/deploy.sh deploy  <staging|production>          preflight → build → warn the players online (5 minutes, 1 minute) →
#                                                                  migrations (release_command) → replace the one Machine →
#                                                                  refuse a second Machine → health + readiness smoke
#   server/deploy/deploy.sh status  <staging|production>          Machines, releases and /api/ready
#   server/deploy/deploy.sh settings <staging|production>         warn the players, then restart the running version with the
#                                                                  staged secrets (no build)
#   server/deploy/deploy.sh sync    <staging|production>          (the workflow) create the Fly app if it is missing and store
#                                                                  the secrets of the GitHub environment on it (env-from-ci.ts)
#
# The "Deploy server" GitHub workflow runs the same `deploy` (with a database backup first for production).
# Only `sync` creates anything: an empty Fly app (free; the Machine that costs money starts with `deploy`), when the owner runs
# the workflow. Locally, create it yourself: fly apps create <name> (LAUNCH.md).
# SKIP_WARNING=true deploys at once, without a word to the players (an urgent fix).
set -euo pipefail
cd "$(dirname "$0")/../.."
cmd="${1:-}"; envname="${2:-}"
case "$envname" in staging|production) ;; *) sed -n '2,16p' "$0"; exit 2 ;; esac
TOML="server/deploy/fly.$envname.toml"
APP="${FLY_APP:-$(sed -nE 's/^app *= *"([^"]+)".*/\1/p' "$TOML")}"
FLY="${FLYCTL:-$(command -v flyctl || command -v fly || true)}"
[ -n "$FLY" ] || { echo "flyctl is not installed: https://fly.io/docs/flyctl/install/"; exit 1; }
REQUIRED=(PUBLIC_URL DATABASE_URL SUPABASE_AUTH_URL SUPABASE_ANON_KEY SESSION_ENCRYPTION_KEY)

machines_json() { "$FLY" machines list -a "$APP" --json; }
count_machines() { machines_json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const m=JSON.parse(s||"[]");console.log(m.filter(x=>x.state!=="destroyed"&&!(x.config&&x.config.metadata&&x.config.metadata.fly_process_group==="fly_app_release_command")).length)})'; }

preflight() {
  "$FLY" auth whoami >/dev/null || { echo "not signed in to Fly.io: fly auth login (or FLY_API_TOKEN)"; exit 1; }
  "$FLY" status -a "$APP" >/dev/null 2>&1 || { echo "Fly app '$APP' does not exist (or this token cannot see it): fly apps create $APP --org personal"; exit 1; }
  local have; have="$("$FLY" secrets list -a "$APP" --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s||"[]").map(x=>x.Name||x.name).join(" ")))')"
  local miss=(); for k in "${REQUIRED[@]}"; do [[ " $have " == *" $k "* ]] || miss+=("$k"); done
  if [ ${#miss[@]} -gt 0 ]; then echo "app '$APP' is missing secrets: ${miss[*]}  (server/deploy/deploy.sh secrets $envname)"; exit 1; fi
  local n; n="$(count_machines)"
  if [ "$n" -gt 1 ]; then echo "app '$APP' has $n Machines; exactly one may run a realm. Destroy the extra: fly machines list -a $APP; fly machine destroy <id> -a $APP"; exit 1; fi
  echo "preflight ok: app $APP, secrets present, $n Machine(s)"
}

# The restart notice (server/src/ops/restart-notice.ts, docs/server/DEPLOYMENT.md): asked on the Machine itself, with a key made
# there from its own secrets, so nothing has to be set up and no key comes out. `notice 0` only asks; `notice 5` and `notice 1`
# tell everyone online. Prints how many players are connected; fails when the server cannot be asked or is an older version.
notice() {
  local js out
  js='const c=require("crypto"),e=process.env,m='"$1"',h={authorization:"Bearer "+c.createHmac("sha256",Buffer.from(e.SESSION_ENCRYPTION_KEY||"","base64")).update("shardfall/restart-notice/v1").digest("hex")},o=(e.CF_ORIGIN_SECRET||"").trim();if(o)h["x-origin-secret"]=o;if(m)h["content-type"]="application/json";fetch("http://127.0.0.1:"+(e.PORT||8787)+"/api/ops/restart-notice",{method:m?"POST":"GET",headers:h,body:m?JSON.stringify({minutes:m}):undefined,signal:AbortSignal.timeout(10000)}).then(async r=>console.log("NOTICE:"+r.status+":"+(r.ok?(await r.json()).online:""))).catch(()=>console.log("NOTICE:0:"))'
  out="$(timeout -k 5 60 "$FLY" ssh console -a "$APP" -C "node -e '$js'" </dev/null 2>/dev/null | tr -d '\r' | sed -n 's/^NOTICE:200:\([0-9][0-9]*\)$/\1/p' | head -n 1)" || true
  [ -n "$out" ] && echo "$out"
}

# Tells the players and waits until the restart they were told about. It never stops a deploy: when it cannot speak, the deploy goes on.
MINUTE="${RESTART_MINUTE_SECONDS:-60}"   # tests shorten it
warn_players() {
  local n
  if [ "${SKIP_WARNING:-}" = true ]; then echo "players are not warned (SKIP_WARNING)"; return 0; fi
  if ! n="$(notice 5)"; then echo "::warning::The players could not be told about the restart; going on without a warning."; return 0; fi
  if [ "$n" = 0 ]; then echo "nobody is online: no warning, no wait"; return 0; fi
  echo "told $n player(s): the server restarts in 5 minutes"; sleep $((MINUTE * 4))
  if ! n="$(notice 1)"; then echo "::warning::The 1 minute notice could not be sent; waiting out the time the players were given."
  elif [ "$n" = 0 ]; then echo "nobody is online any more: going on"; return 0
  else echo "told $n player(s): the server restarts in 1 minute"; fi
  sleep "$MINUTE"
}

smoke() {
  local url="${SMOKE_URL:-https://$APP.fly.dev}"   # SMOKE_URL: the realm's PUBLIC_URL once its domain points at Fly
  echo "smoke test: $url"
  for i in $(seq 1 30); do
    if curl -fsS --max-time 10 "$url/api/health" >/dev/null 2>&1; then break; fi
    [ "$i" = 30 ] && { echo "/api/health did not answer 200 within 5 minutes"; exit 1; }; sleep 10
  done
  curl -fsS --max-time 10 "$url/api/health"; echo
  curl -fsS --max-time 10 "$url/api/ready" -o /tmp/shardfall-ready.json || { echo "/api/ready is not 200 (database or Auth unreachable):"; cat /tmp/shardfall-ready.json 2>/dev/null; exit 1; }
  node -e 'const r=require("/tmp/shardfall-ready.json");console.log("ready: database",r.db,"auth",r.auth)'
  # behind Cloudflare (CF_ORIGIN_SECRET) the page itself answers only with the origin header; health and readiness stay open
  local hdr=(); [ -n "${CF_ORIGIN_SECRET:-}" ] && hdr=(-H "x-origin-secret: $CF_ORIGIN_SECRET")
  # a closed beta that this version does not know about would leave sign-up open: say so loudly (docs/server/BETA_CODE.md)
  if [ -n "${BETA_CODE:-}${BETA_MAX_ACCOUNTS:-}" ]; then
    curl -fsS --max-time 10 "${hdr[@]}" "$url/api/config" | grep -q '"beta":{' && echo "closed beta: on" || { echo "the beta code is set but the running version does not ask for it: SIGN-UP IS OPEN"; exit 1; }
  fi
  curl -fsS --max-time 10 "${hdr[@]}" -o /dev/null -w "game page: HTTP %{http_code}, %{size_download} bytes\n" "$url/"
}

case "$cmd" in
  secrets)
    file="${3:-server/deploy/.env.$envname}"
    [ -f "$file" ] || { echo "no $file: cp server/deploy/secrets.example.env $file and fill it in"; exit 1; }
    tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
    node --import tsx server/deploy/check-env.ts "$file" --fly-import > "$tmp"
    "$FLY" secrets import -a "$APP" --stage < "$tmp"
    echo "secrets staged on $APP; they take effect at the next deploy" ;;
  sync)
    [ -n "${DATABASE_URL:-}" ] || { echo "sync: no DATABASE_URL in this GitHub environment; leaving the app's secrets as they are"; exit 0; }
    "$FLY" auth whoami >/dev/null || { echo "not signed in to Fly.io (FLY_API_TOKEN)"; exit 1; }
    if ! "$FLY" status -a "$APP" >/dev/null 2>&1; then
      echo "creating the Fly app $APP (org ${FLY_ORG:-personal})"; "$FLY" apps create "$APP" --org "${FLY_ORG:-personal}"
    fi
    have="$("$FLY" secrets list -a "$APP" --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s||"[]").map(x=>x.Name||x.name).join(" ")))')"
    work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
    node --import tsx server/deploy/env-from-ci.ts "$work/check.env" --have "$have" > "$work/import.txt"
    node --import tsx server/deploy/check-env.ts "$work/check.env"
    "$FLY" secrets import -a "$APP" --stage < "$work/import.txt"
    echo "secrets staged on $APP; they take effect with this deploy" ;;
  check) preflight ;;
  deploy)
    preflight
    commit="$(git rev-parse HEAD 2>/dev/null || echo unknown)"
    image="$(date -u +%Y%m%d-%H%M%S)-${commit:0:8}"
    build=(--dockerfile server/Dockerfile --remote-only --build-arg "GIT_COMMIT=$commit" --image-label "$image")
    # The image is built before anyone is warned, so the time players are told is the time it takes; a build that fails stops here,
    # with nobody told and the running server untouched. A server that cannot announce (an older version, or none yet) is deployed
    # in one go, as before the notice existed; so is one with SKIP_WARNING=true.
    if [ "${SKIP_WARNING:-}" != true ] && notice 0 >/dev/null; then
      "$FLY" deploy . --config "$TOML" --app "$APP" --build-only --push "${build[@]}"
      build=(--image "registry.fly.io/$APP:$image")
      warn_players
    else echo "no warning to players: skipped, or the running server cannot announce a restart"; fi
    # --ha=false: fly would otherwise create a second, standby Machine on the first deploy; a realm runs on exactly one
    "$FLY" deploy . --config "$TOML" --app "$APP" --ha=false "${build[@]}" --wait-timeout 10m
    n="$(count_machines)"
    if [ "$n" != 1 ]; then echo "after the deploy app '$APP' has $n Machines, not 1: fix it before players connect (fly machines list -a $APP)"; exit 1; fi
    smoke ;;
  settings)
    preflight
    warn_players
    "$FLY" secrets deploy -a "$APP"   # the staged secrets, on the version that is running: one restart, no build and no migration
    smoke ;;
  status)
    "$FLY" status -a "$APP"; "$FLY" releases -a "$APP" | head -6; smoke ;;
  *) sed -n '2,16p' "$0"; exit 2 ;;
esac
