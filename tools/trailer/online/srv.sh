#!/bin/bash
# Local online stack for trailer footage (dev only; every key here is the public dev key from server/dev/). Needs Docker running.
#   tools/trailer/online/srv.sh up      start Postgres + Auth + Mailpit (docker compose), migrate, start the game server on :8787
#   tools/trailer/online/srv.sh stop    stop the server (the containers stay)
#   tools/trailer/online/srv.sh down    stop everything and wipe the database
# Docker Hub throttles anonymous pulls (HTTP 429): if an image pull fails, wait a minute and retry. Other registries are not reachable here.
cd "$(dirname "$0")/../../.."
W=/tmp/trailer-online; mkdir -p $W
case "$1" in
stop) pkill -INT -f 'server/src/index.ts'; for i in $(seq 1 40); do pgrep -f 'server/src/index.ts' >/dev/null || exit 0; sleep .5; done; pkill -9 -f 'server/src/index.ts'; exit 0;;
down) "$0" stop; docker compose -f server/dev/docker-compose.yml down -v; exit 0;;
up) ;; *) echo "usage: $0 up|stop|down"; exit 2;;
esac
docker compose -f server/dev/docker-compose.yml up -d --wait >/dev/null
[ -f $W/keys.env ] || node --import tsx server/dev/keys.ts > $W/keys.env
export DATABASE_URL=postgres://postgres:postgres@localhost:54329/postgres DATABASE_SSL=off
set -a; . $W/keys.env; set +a
npm run -s migrate >$W/migrate.log 2>&1 || { tail -5 $W/migrate.log; exit 1; }
NODE_ENV=development PUBLIC_URL=http://localhost:8787 PORT=8787 SUPABASE_AUTH_URL=http://localhost:9999 \
  SESSION_ENCRYPTION_KEY=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY= OAUTH_GOOGLE_ENABLED=true AUTH_RATE_LIMIT_PER_MINUTE=200 LOG_LEVEL=warn \
  nohup node --import tsx server/src/index.ts >> $W/server.log 2>&1 < /dev/null &
for i in $(seq 1 120); do curl -sf localhost:8787/api/ready >/dev/null && echo ready && exit 0; sleep .5; done; echo notready; tail -20 $W/server.log; exit 1
