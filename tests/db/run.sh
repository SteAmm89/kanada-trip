#!/usr/bin/env bash
# Prüft die SQL-Skripte auf einem Wegwerf-Postgres. Fasst die echte Datenbank nicht an.
set -euo pipefail
cd "$(dirname "$0")/../.."
bin=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1 || true); [ -n "$bin" ] && PATH="$bin:$PATH"
d=$(mktemp -d); cp -r supabase tests/db "$d/"; as=()
if [ "$(id -u)" = 0 ]; then chown -R postgres "$d"; as=(runuser -u postgres --); fi
r() { "${as[@]}" env PATH="$PATH" "$@"; }
trap 'r pg_ctl -D "$d/pg" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$d"' EXIT
r initdb -D "$d/pg" -U postgres -A trust >/dev/null
r pg_ctl -D "$d/pg" -o "-c listen_addresses='' -k $d" -w -l "$d/log" start >/dev/null
q() { r psql -h "$d" -U postgres -qAtX -v ON_ERROR_STOP=1 "$@"; }
gleich() { [ "$1" = "$2" ] || { echo "FEHLER $3: $1 statt $2"; exit 1; }; echo "ok  $3"; }
q -f "$d/db/stub.sql"
q -f "$d/supabase/geraetefreigabe.sql" 2>/dev/null
q -f "$d/supabase/geraetefreigabe.sql" 2>/dev/null # mehrfach ausführbar
q -f "$d/db/test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep .
node scripts/neuer-schluessel.mjs geheim 2>/dev/null > "$d/neu.sql"; chmod a+r "$d/neu.sql"; q -f "$d/neu.sql"
gleich "$(q -c "select count(*)||'|'||bool_or(require_device)||'|'||(select count(*) from trip_devices)||'|'||(select count(*) from docs)||'|'||bool_or(key_hash=encode(sha256('geheim'),'hex')) from trips")" '2|true|2|1|false' 'Schlüsselwechsel behält Geräte und Daten'
q -f "$d/supabase/geraetefreigabe-aus.sql"
gleich "$(q -c "select bool_or(require_device)||'|'||(select count(*) from trip_devices)||'|'||(select count(*) from docs) from trips")" 'false|0|1' 'Notausgang'
