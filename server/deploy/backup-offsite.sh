#!/usr/bin/env bash
# Encrypted off-site copies of the game database (docs/server/BACKUPS.md "Schedule"). Used by .github/workflows/backup.yml;
# runs anywhere with Node 22, the PostgreSQL client tools (pg_dump at least the server's major version), age and the AWS CLI.
#
#   backup-offsite.sh backup [daily|predeploy]   npm run db:backup → db:verify → tar | age (public key) → upload → prune
#   backup-offsite.sh fetch-latest DIR           download the newest copy, decrypt it (private key) and unpack it into DIR
#
# Environment (all from the host's secret store, never the command line):
#   DATABASE_URL, DATABASE_SSL, DATABASE_CA_CERT   the database, as the server reads them (backup)
#   BACKUP_AGE_RECIPIENT                           age public key, "age1…" (backup); its private half is kept elsewhere
#   BACKUP_AGE_IDENTITY                            age private key, "AGE-SECRET-KEY-1…" (fetch-latest, the monthly drill only)
#   BACKUP_S3_BUCKET, BACKUP_S3_ENDPOINT           e.g. shardfall-backups and https://<account-id>.r2.cloudflarestorage.com
#   AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY       an R2 API token limited to that bucket (Object Read & Write)
#   BACKUP_PREFIX                                  optional folder in the bucket, default the realm name "production"
#
# Kept: every daily copy 8 days, the Sunday copy 5 weeks (weekly/), pre-deploy copies 30 days. Objects are
# shardfall-YYYYMMDDTHHMMSSZ.tar.age (UTC); the name holds no secret and the contents are only readable with the private key.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${BACKUP_S3_BUCKET:?}" "${BACKUP_S3_ENDPOINT:?}"
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-auto}"
PREFIX="${BACKUP_PREFIX:-production}"
s3() { aws s3 --endpoint-url "$BACKUP_S3_ENDPOINT" "$@"; }
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT

if [ -n "${DATABASE_CA_CERT:-}" ]; then   # Supabase's own root CA, as the server image's entrypoint does it
  printf '%s\n' "$DATABASE_CA_CERT" > "$work/ca.pem"; export NODE_EXTRA_CA_CERTS="$work/ca.pem" PGSSLROOTCERT="$work/ca.pem"
fi

prune() {   # delete objects in $1/ older than $2 days (db:backup names them shardfall-YYYYMMDDTHHMMSSZ)
  local folder="$1" days="$2" cutoff name d; cutoff="$(date -u -d "-$days days" +%Y%m%d)"
  { s3 ls "s3://$BACKUP_S3_BUCKET/$PREFIX/$folder/" || true; } | awk '{print $4}' | while read -r name; do   # ls exits 1 on an empty folder
    d="$(sed -nE 's/^shardfall-([0-9]{8})T.*/\1/p' <<<"$name")"
    if [ -n "$d" ] && [ "$d" -lt "$cutoff" ]; then s3 rm "s3://$BACKUP_S3_BUCKET/$PREFIX/$folder/$name"; fi
  done
}

case "${1:-}" in
  backup)
    kind="${2:-daily}"; : "${DATABASE_URL:?}" "${BACKUP_AGE_RECIPIENT:?}"
    npm run -s db:backup -- --out "$work/out"
    dir="$(ls -d "$work"/out/shardfall-* | sort | tail -1)"; name="$(basename "$dir")"
    npm run -s db:verify -- "$dir"
    tar -C "$work/out" -cf - "$name" | age -r "$BACKUP_AGE_RECIPIENT" -o "$work/$name.tar.age"
    size="$(stat -c %s "$work/$name.tar.age")"
    s3 cp --only-show-errors "$work/$name.tar.age" "s3://$BACKUP_S3_BUCKET/$PREFIX/$kind/$name.tar.age"
    if [ "$kind" = daily ] && [ "$(date -u +%u)" = 7 ]; then s3 cp --only-show-errors "$work/$name.tar.age" "s3://$BACKUP_S3_BUCKET/$PREFIX/weekly/$name.tar.age"; fi
    case "$kind" in daily) prune daily 8; prune weekly 35 ;; predeploy) prune predeploy 30 ;; esac
    echo "uploaded $PREFIX/$kind/$name.tar.age ($size bytes, encrypted)"
    if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "Backup \`$PREFIX/$kind/$name.tar.age\`: $size bytes, verified, encrypted, uploaded." >> "$GITHUB_STEP_SUMMARY"; fi
    ;;
  fetch-latest)
    out="${2:?usage: fetch-latest DIR}"; : "${BACKUP_AGE_IDENTITY:?}"
    latest="$( { s3 ls "s3://$BACKUP_S3_BUCKET/$PREFIX/daily/" || true; } | awk '{print $4}' | grep '^shardfall-.*\.tar\.age$' | sort | tail -1)"
    [ -n "$latest" ] || { echo "no daily backup in $PREFIX/daily/"; exit 1; }
    s3 cp --only-show-errors "s3://$BACKUP_S3_BUCKET/$PREFIX/daily/$latest" "$work/$latest"
    umask 077; printf '%s\n' "$BACKUP_AGE_IDENTITY" > "$work/key.txt"
    mkdir -p "$out"; age -d -i "$work/key.txt" "$work/$latest" | tar -C "$out" -xf -
    echo "$out/${latest%.tar.age}"
    ;;
  *) sed -n '2,18p' "$0"; exit 2 ;;
esac
