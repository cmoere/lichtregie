#!/bin/sh
# Example for a wall button or another control system: switches a scene with an API key.
# Create the key in the administration on the server (Benutzer → Neuer Schlüssel, rights "read" and "control").
# Usage: PGB_KEY=pgbk_… ./wandtaster.sh "Saallicht"      PGB_KEY=pgbk_… ./wandtaster.sh aus
SERVER="${PGB_SERVER:-https://licht.local}"; CA="${PGB_CA:-./pgb-light.crt}"
[ -f "$CA" ] || curl -fsS -o "$CA" "${PGB_SETUP:-http://licht.local}/pgb-light.crt" || exit 1
call() { curl -fsS --cacert "$CA" -H "Authorization: Bearer $PGB_KEY" -H "Content-Type: application/json" "$@"; }
if [ "$1" = aus ]; then call -X POST -d '{}' "$SERVER/api/v1/blackout" >/dev/null && echo "Licht aus"; exit; fi
ID=$(call "$SERVER/api/v1/scenes" | python3 -c 'import json,sys; print(next((s["id"] for s in json.load(sys.stdin)["scenes"] if s["name"]==sys.argv[1]), ""))' "$1")
[ -n "$ID" ] || { echo "Szene nicht gefunden"; exit 1; }
call -X POST -d '{}' "$SERVER/api/v1/scenes/$ID/activate" >/dev/null && echo "$1"
