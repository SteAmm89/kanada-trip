#!/usr/bin/env bash
# Prüft die SQL-Skripte auf einem Wegwerf-Postgres. Fasst die echte Datenbank nicht an.
set -euo pipefail
cd "$(dirname "$0")/../.."
bin=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1 || true); [ -n "$bin" ] && PATH="$bin:$PATH"
d=$(mktemp -d); cp -r supabase tests/db scripts "$d/"; as=()
if [ "$(id -u)" = 0 ]; then chown -R postgres "$d"; as=(runuser -u postgres --); fi
trap '"${as[@]}" env PATH="$PATH" pg_ctl -D "$d/pg" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$d"' EXIT
r() { "${as[@]}" env PATH="$PATH" "$@"; }
r initdb -D "$d/pg" -U postgres -A trust >/dev/null
r pg_ctl -D "$d/pg" -o "-c listen_addresses='' -k $d" -w -l "$d/log" start >/dev/null
q() { r psql -h "$d" -U postgres -qAtX -v ON_ERROR_STOP=1 "$@"; }
gleich() { [ "$1" = "$2" ] || { echo "FEHLER $3: $1 statt $2"; exit 1; }; echo "ok  $3"; }
q -f "$d/db/stub.sql"
q -f "$d/supabase/01-anmeldung-vorbereiten.sql"
q -f "$d/supabase/01-anmeldung-vorbereiten.sql" 2>/dev/null   # mehrfach ausführbar
q -c "alter database postgres set t.datei = '$d/supabase/02-einschalten.sql'"
q -f "$d/db/test.sql"
# Ganzer Weg: einschalten, Schlüssel wechseln, ausschalten
q -c "delete from trips where key_hash = encode(sha256('andere'),'hex'); insert into trip_members select key_hash,'anna@example.test' from trips; update trips set require_login=false; update auth.users set last_sign_in_at=now()"
q -f "$d/supabase/02-einschalten.sql"
gleich "$(q -c 'select require_login from trips')" t 'Einschalten'
node scripts/neuer-schluessel.mjs geheim 2>/dev/null > "$d/neu.sql"; q -f "$d/neu.sql"
gleich "$(q -c "select count(*)||'|'||bool_and(require_login)||'|'||(select count(*) from trip_members)||'|'||(select count(*) from docs)||'|'||bool_or(key_hash=encode(sha256('geheim'),'hex')) from trips")" '1|true|1|1|false' 'Schlüsselwechsel behält Anmeldung, Liste und Daten'
q -f "$d/supabase/03-ausschalten.sql"
gleich "$(q -c 'select require_login from trips')" f 'Ausschalten'
