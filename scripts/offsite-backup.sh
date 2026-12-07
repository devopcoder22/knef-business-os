#!/usr/bin/env bash
# ============================================================
# KNEF Business OS — nightly off-site backup to Cloudflare R2
#
#   1. pg_dump of the Supabase database (public schema, custom format)
#   2. verify the dump is readable, then upload it to R2 under db/
#   3. copy the uploads volume to R2 under uploads/ (additive: files
#      deleted on the server are kept in the backup)
#   4. prune db/ dumps older than KEEP_DAYS_REMOTE in R2 and local copies
#      older than KEEP_DAYS_LOCAL
#   5. on any failure, send a Telegram alert (TELEGRAM_BOT_TOKEN /
#      TELEGRAM_CHAT_ID from the app .env)
#
# Runs on the Docker host (not inside the app), using pinned postgres and
# rclone images, so it keeps working even if the app containers are down.
#
# R2 credentials live in $CONF (chmod 600), never in git:
#   R2_ACCOUNT_ID=...        Cloudflare account ID
#   R2_ACCESS_KEY_ID=...     R2 API token access key
#   R2_SECRET_ACCESS_KEY=... R2 API token secret
#   R2_BUCKET=knef-backups
#
# Restore a dump into an empty database:
#   pg_restore --no-owner --no-privileges -d "$DATABASE_URL" knef_<ts>.dump
# ============================================================
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/knef/knef-business-os}"
CONF="${CONF:-/opt/knef/backup/r2.env}"
LOCAL_DIR="${LOCAL_DIR:-/opt/knef/backups}"
UPLOADS_VOLUME="${UPLOADS_VOLUME:-knef-business-os_uploads}"
KEEP_DAYS_REMOTE="${KEEP_DAYS_REMOTE:-30}"
KEEP_DAYS_LOCAL="${KEEP_DAYS_LOCAL:-3}"
PG_IMAGE="postgres:17-alpine"            # must be >= the Supabase server major version
RCLONE_IMAGE="rclone/rclone:1.68.2"

log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }

env_value() {
  # Read one KEY=value from the app .env without sourcing the whole file.
  grep -E "^$1=" "$APP_DIR/.env" 2>/dev/null | tail -1 | cut -d= -f2-
}

notify_failure() {
  local message="$1"
  local token chat
  token="$(env_value TELEGRAM_BOT_TOKEN)"
  chat="$(env_value TELEGRAM_CHAT_ID)"
  if [[ -n "$token" && -n "$chat" ]]; then
    curl -fsS -m 20 "https://api.telegram.org/bot${token}/sendMessage" \
      --data-urlencode "chat_id=${chat}" \
      --data-urlencode "text=⚠️ KNEF off-site backup FAILED on $(hostname): ${message}" \
      >/dev/null || log "WARN: Telegram alert could not be sent"
  fi
}

current_step="starting"
trap 'rc=$?; log "ERROR: backup failed during: ${current_step} (exit ${rc})"; notify_failure "${current_step} (exit ${rc})"; exit ${rc}' ERR

# Only one run at a time.
exec 9>"/tmp/knef-offsite-backup.lock"
if ! flock -n 9; then
  log "Another backup is still running; skipping."
  exit 0
fi

current_step="loading R2 config"
[[ -r "$CONF" ]] || { log "ERROR: missing $CONF"; false; }
# shellcheck disable=SC1090
source "$CONF"
for var in R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET; do
  # An explicit test (not ${var:?}) so a missing value goes through the ERR trap and alerts.
  if [[ -z "${!var:-}" ]]; then
    current_step="loading R2 config: $var is empty in $CONF"
    false
  fi
done

rclone() {
  docker run --rm \
    -e RCLONE_CONFIG=/dev/null \
    -e RCLONE_CONFIG_R2_TYPE=s3 \
    -e RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
    -e RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" \
    -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
    -e RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com" \
    -e RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true \
    -v "$LOCAL_DIR:/backups:ro" \
    -v "$UPLOADS_VOLUME:/uploads:ro" \
    "$RCLONE_IMAGE" "$@"
}

mkdir -p "$LOCAL_DIR/db"
ts="$(date -u +%Y%m%dT%H%M%SZ)"
dump_name="knef_${ts}.dump"

current_step="pg_dump"
log "Dumping database to $dump_name"
docker run --rm \
  --env-file "$APP_DIR/.env" \
  -e DUMP_NAME="$dump_name" \
  -v "$LOCAL_DIR/db:/out" \
  "$PG_IMAGE" sh -ec '
    pg_dump "${DATABASE_URL%%\?*}" \
      --format=custom --compress=6 \
      --schema=public --extension=vector --extension=pg_trgm \
      --no-owner --no-privileges \
      --file="/out/${DUMP_NAME}"
    # Verify the archive is readable and actually contains table data.
    entries=$(pg_restore --list "/out/${DUMP_NAME}" | grep -c "TABLE DATA")
    [ "$entries" -gt 0 ] || { echo "dump has no TABLE DATA entries" >&2; exit 1; }
    echo "TABLE_DATA_ENTRIES=$entries"
  '
size_bytes="$(stat -c %s "$LOCAL_DIR/db/$dump_name")"
log "Dump OK: ${size_bytes} bytes"

current_step="upload database dump to R2"
rclone copyto "/backups/db/$dump_name" "r2:${R2_BUCKET}/db/$dump_name"
log "Uploaded db/$dump_name"

current_step="copy uploads to R2"
rclone copy /uploads "r2:${R2_BUCKET}/uploads" --transfers 4
log "Uploads copied"

current_step="prune old dumps in R2"
rclone delete "r2:${R2_BUCKET}/db" --min-age "${KEEP_DAYS_REMOTE}d"

current_step="prune local dumps"
find "$LOCAL_DIR/db" -maxdepth 1 -name 'knef_*.dump' -mtime +"$KEEP_DAYS_LOCAL" -delete

date -u +%Y-%m-%dT%H:%M:%SZ > "$LOCAL_DIR/last-success"
log "Backup complete"
