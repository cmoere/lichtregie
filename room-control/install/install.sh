#!/usr/bin/env bash
# Installs or updates PGB Light Room Control on a Raspberry Pi or another Linux computer with systemd.
#   curl -fsSL https://github.com/cmoere/lichtregie/releases/latest/download/room-control-install.sh | sudo bash
# or from the unpacked package:  sudo ./install/install.sh
# Options: --version 0.44.0 · --node /usr/bin/node (use an existing Node 22, for a computer without internet)
set -euo pipefail

main() {
REPO="cmoere/lichtregie"; HOME_DIR="/opt/pgb-room-control"; DATA="/var/lib/pgb-room-control"; CONF="/etc/pgb-room-control"; SERVICE="pgb-room-control"
VERSION=""; OWN_NODE=""; NEED_NODE="22.16.0"
say() { printf '\033[1m%s\033[0m\n' "$*"; }
stop() { printf 'Abbruch: %s\n' "$*" >&2; exit 1; }
while [ $# -gt 0 ]; do case "$1" in --version) VERSION="${2:?}"; shift 2;; --node) OWN_NODE="${2:?}"; shift 2;; *) stop "Unbekannte Option $1";; esac; done

[ "$(id -u)" = 0 ] || stop "Bitte mit sudo starten."
[ "$(uname -s)" = Linux ] || stop "Die Installation läuft nur unter Linux (Raspberry Pi OS, Debian, Ubuntu)."
command -v systemctl >/dev/null || stop "systemd fehlt auf diesem System."
for tool in curl tar sha256sum; do command -v $tool >/dev/null || stop "Das Programm $tool fehlt. Installiere es mit: sudo apt install $tool"; done
newer() { [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | head -n1)" = "$2" ]; }

TEMP="$(mktemp -d)"; trap 'rm -rf "$TEMP"' EXIT
HERE="$(cd "$(dirname "${BASH_SOURCE[0]:-/nonexistent/x}")" 2>/dev/null && pwd || true)"
if [ -z "$VERSION" ] && [ -n "$HERE" ] && [ -f "$HERE/../server.mjs" ] && [ -f "$HERE/../version.json" ]; then
  # A copy, because an update from the installed version itself moves that folder.
  cp -rL "$HERE/.." "$TEMP/source"; SOURCE="$TEMP/source"
else
  if [ -z "$VERSION" ]; then
    say "Suche die neueste Version …"
    VERSION="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest" | sed -n 's#.*/tag/v##p')"
    [ -n "$VERSION" ] || stop "Die neueste Version ist nicht abrufbar. Ist der Computer im Internet?"
  fi
  [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "Ungültige Versionsnummer: $VERSION"
  say "Lade Room Control $VERSION …"
  BASE="https://github.com/$REPO/releases/download/v$VERSION"; FILE="pgb-room-control-$VERSION.tar.gz"
  curl -fL --retry 3 --progress-bar -o "$TEMP/$FILE" "$BASE/$FILE" || stop "Der Download ist fehlgeschlagen."
  curl -fsSL --retry 3 -o "$TEMP/sums" "$BASE/SHA256SUMS.txt" || stop "Die Prüfsummen fehlen."
  (cd "$TEMP" && grep -E "[ *]$FILE\$" sums | sha256sum -c --quiet -) || stop "Die Prüfsumme stimmt nicht. Versuche es noch einmal."
  tar -xzf "$TEMP/$FILE" -C "$TEMP" --no-same-owner; SOURCE="$TEMP/pgb-room-control-$VERSION"
fi
VERSION="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$SOURCE/version.json")"
[ -n "$VERSION" ] || stop "Das Paket ist unvollständig."

# Own copy of Node, independent of the packages of the system
NODE="$HOME_DIR/node/bin/node"
mkdir -p "$HOME_DIR/versions"
if [ -n "$OWN_NODE" ]; then
  newer "$("$OWN_NODE" -p 'process.versions.node')" "$NEED_NODE" || stop "Node $NEED_NODE oder neuer wird gebraucht."
  rm -rf "$HOME_DIR/node"; mkdir -p "$HOME_DIR/node/bin"; cp -L "$OWN_NODE" "$NODE"
elif ! { [ -x "$NODE" ] && newer "$("$NODE" -p 'process.versions.node' 2>/dev/null || echo 0)" "$NEED_NODE"; }; then
  case "$(uname -m)" in aarch64|arm64) ARCH=linux-arm64;; armv7l|armv8l) ARCH=linux-armv7l;; x86_64) ARCH=linux-x64;; *) stop "Dieser Prozessor ($(uname -m)) wird nicht unterstützt. Ein Raspberry Pi 3, 4 oder 5 geht.";; esac
  # 64-bit kernel with a 32-bit system, as on older Raspberry Pi OS cards
  if [ "$ARCH" = linux-arm64 ] && [ "$(getconf LONG_BIT)" = 32 ]; then ARCH=linux-armv7l; fi
  say "Lade Node.js 22 …"
  curl -fsSL --retry 3 -o "$TEMP/node.sums" "https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt" || stop "nodejs.org ist nicht erreichbar."
  ARCHIVE="$(sed -n "s/.* \(node-v[0-9.]*-$ARCH\.tar\.gz\)\$/\1/p" "$TEMP/node.sums" | head -n1)"; [ -n "$ARCHIVE" ] || stop "Für $ARCH gibt es kein Node 22."
  curl -fL --retry 3 --progress-bar -o "$TEMP/$ARCHIVE" "https://nodejs.org/dist/latest-v22.x/$ARCHIVE" || stop "Der Download von Node ist fehlgeschlagen."
  (cd "$TEMP" && grep " $ARCHIVE\$" node.sums | sha256sum -c --quiet -) || stop "Die Prüfsumme von Node stimmt nicht."
  rm -rf "$HOME_DIR/node.new"; mkdir -p "$HOME_DIR/node.new"; tar -xzf "$TEMP/$ARCHIVE" -C "$HOME_DIR/node.new" --strip-components=1 --no-same-owner
  rm -rf "$HOME_DIR/node"; mv "$HOME_DIR/node.new" "$HOME_DIR/node"
fi
"$NODE" --version >/dev/null || stop "Node lässt sich auf diesem System nicht starten."

id pgb-room >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin pgb-room
mkdir -p "$CONF" "$DATA"; chown pgb-room:pgb-room "$DATA"; chmod 700 "$DATA"
[ -f "$CONF/config.json" ] || install -m 644 "$SOURCE/examples/config.json" "$CONF/config.json"

BEFORE="$(readlink "$HOME_DIR/current" 2>/dev/null || true)"
# Backup of the data before an update
if [ -f "$HOME_DIR/current/server.mjs" ] && [ -f "$DATA/room-control.sqlite" ]; then pgb-room-control backup >/dev/null || stop "Die Sicherung vor dem Update ist fehlgeschlagen. Es wurde nichts geändert."; fi
say "Installiere Version $VERSION …"
KEPT=""
rm -rf "$HOME_DIR/versions/$VERSION.new"; cp -r "$SOURCE" "$HOME_DIR/versions/$VERSION.new"
chown -R root:root "$HOME_DIR/versions/$VERSION.new"; chmod -R go+rX,go-w "$HOME_DIR"
cat > /usr/local/bin/pgb-room-control <<'WRAP'
#!/bin/sh
# Commands: status · logs · restart · setup-code · reset-admin · backup [DATEI] · restore DATEI [PASSWORT] · version
NODE=/opt/pgb-room-control/node/bin/node; SERVER=/opt/pgb-room-control/current/server.mjs; DATA=/var/lib/pgb-room-control
case "${1:-status}" in
  status) exec systemctl status pgb-room-control --no-pager;;
  logs) exec journalctl -u pgb-room-control -n 100 --no-pager;;
esac
[ "$(id -u)" = 0 ] || { echo "Bitte mit sudo starten."; exit 1; }
export PGB_ROOM_CONFIG=/etc/pgb-room-control/config.json
own() { runuser -u pgb-room -- "$NODE" --no-warnings "$SERVER" "$@"; }
case "$1" in
  restart) exec systemctl restart pgb-room-control;;
  backup) if [ -n "${2:-}" ]; then own backup "$DATA/export.json" >/dev/null && mv "$DATA/export.json" "$2" && chown root:root "$2" && chmod 600 "$2" && echo "Gespeichert: $2"; else own backup; fi;;
  restore) [ -f "${2:-}" ] || { echo "Datei fehlt."; exit 1; }
    install -o pgb-room -g pgb-room -m 600 "$2" "$DATA/restore.json"; systemctl stop pgb-room-control
    own restore "$DATA/restore.json" ${3:+"$3"}; code=$?; rm -f "$DATA/restore.json"; systemctl start pgb-room-control; exit $code;;
  *) own "$@";;
esac
WRAP
chmod 755 /usr/local/bin/pgb-room-control

if [ -d "$HOME_DIR/versions/$VERSION" ]; then KEPT="$VERSION.old"; rm -rf "$HOME_DIR/versions/$KEPT"; mv "$HOME_DIR/versions/$VERSION" "$HOME_DIR/versions/$KEPT"; if [ "$BEFORE" = "versions/$VERSION" ]; then BEFORE="versions/$KEPT"; fi; fi
mv "$HOME_DIR/versions/$VERSION.new" "$HOME_DIR/versions/$VERSION"
ln -sfn "versions/$VERSION" "$HOME_DIR/current"
install -m 644 "$SOURCE/install/pgb-room-control.service" /etc/systemd/system/pgb-room-control.service
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then for net in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16; do ufw allow from $net to any port 80,443 proto tcp >/dev/null; ufw allow from $net to any port 5353 proto udp >/dev/null; done; fi
systemctl daemon-reload; systemctl enable "$SERVICE" >/dev/null 2>&1; systemctl restart "$SERVICE"

PORT="$(sed -n 's/.*"httpsPort": *\([0-9]*\).*/\1/p' "$CONF/config.json")"; READY=""
# The certificate of the server is its own, so this check on the same computer looks only at the answer.
for _ in $(seq 1 40); do sleep 1; if curl -fsk --noproxy 127.0.0.1 --max-time 2 "https://127.0.0.1:${PORT:-443}/api/v1/ping" >/dev/null 2>&1; then READY=1; break; fi; done
if [ -z "$READY" ]; then
  journalctl -u "$SERVICE" -n 25 --no-pager 2>/dev/null || true
  if [ -n "$BEFORE" ] && [ -d "$HOME_DIR/$BEFORE" ]; then ln -sfn "$BEFORE" "$HOME_DIR/current"; systemctl restart "$SERVICE"; stop "Die neue Version startet nicht. Die alte läuft wieder."; fi
  stop "Der Server startet nicht. Läuft schon ein anderes Programm auf Port 80 oder 443? Die Ports stehen in $CONF/config.json."
fi
[ -z "$KEPT" ] || rm -rf "$HOME_DIR/versions/$KEPT"
# The last three versions stay for a way back.
ls -1dt "$HOME_DIR"/versions/* | tail -n +4 | xargs -r rm -rf
ADDRESS="$(hostname -I 2>/dev/null | awk '{print $1}')"
CODE="$(pgb-room-control setup-code || true)"
say ""; say "PGB Light Room Control $VERSION läuft."
echo "  1. Zertifikat:  http://licht.local/          (oder http://${ADDRESS:-IP-ADRESSE}/)"
echo "  2. Verwaltung:  https://licht.local/admin    (oder https://${ADDRESS:-IP-ADRESSE}/admin)"
echo "  3. iPad:        https://pgbielefeld.neocities.org/licht?setup=1   oder   https://licht.local/licht"
echo "  API:            https://licht.local/api/docs"
echo "  $CODE"
}
main "$@"
