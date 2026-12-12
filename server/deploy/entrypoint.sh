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
exec "$@"
