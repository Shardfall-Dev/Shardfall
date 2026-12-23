#!/bin/sh
# Shardfall server image entrypoint. Supabase signs its Postgres certificates with its own root CA (Dashboard → Database →
# SSL Configuration → Download certificate), which is not in the system store, so DATABASE_SSL=verify fails with
# "self-signed certificate in certificate chain". Put the PEM text in the DATABASE_CA_CERT secret and it is trusted here
# (node: NODE_EXTRA_CA_CERTS, read once at start; pg_dump/psql: PGSSLROOTCERT). The secret is never logged.
set -eu
if [ -n "${DATABASE_CA_CERT:-}" ]; then
  f="${TMPDIR:-/tmp}/database-ca.pem"
  printf '%s\n' "$DATABASE_CA_CERT" > "$f"
  export NODE_EXTRA_CA_CERTS="$f" PGSSLROOTCERT="$f"
fi
# 2026-12-23 (tick cost, 200 players): node sizes the space for new objects from the machine's memory, 8 MB on a 2 GB machine, and the
# server filled that several times a second. A larger one is collected less often and lets less through to the slow collections.
# It costs up to three times its size in memory, so a small machine keeps node's own. NODE_NEW_SPACE_MB sets it by hand (0: node's own).
if [ "${1:-}" = node ]; then
  mb="${NODE_NEW_SPACE_MB:-}"
  if [ -z "$mb" ]; then
    kb=$(awk '/^MemTotal:/ { print $2 }' /proc/meminfo 2>/dev/null || echo 0)
    lim=$(cat /sys/fs/cgroup/memory.max 2>/dev/null || echo max)   # a container's own limit, when it has one
    case "$lim" in ''|*[!0-9]*) ;; *) [ "$((lim / 1024))" -lt "${kb:-0}" ] && kb=$((lim / 1024)) ;; esac
    if [ "${kb:-0}" -ge 1800000 ]; then mb=64; elif [ "${kb:-0}" -ge 900000 ]; then mb=32; else mb=0; fi
  fi
  shift
  if [ "$mb" -gt 0 ]; then set -- "--max-semi-space-size=$mb" "--min-semi-space-size=$mb" "$@"; fi
  set -- node "$@"
fi
exec "$@"
