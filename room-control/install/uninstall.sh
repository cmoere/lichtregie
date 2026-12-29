#!/usr/bin/env bash
# Removes the program. The data (scenes, devices, accesses) stay unless --purge is given.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Bitte mit sudo starten."; exit 1; }
systemctl disable --now pgb-room-control 2>/dev/null || true
rm -f /etc/systemd/system/pgb-room-control.service /usr/local/bin/pgb-room-control; systemctl daemon-reload
rm -rf /opt/pgb-room-control
if [ "${1:-}" = "--purge" ]; then rm -rf /var/lib/pgb-room-control /etc/pgb-room-control; userdel pgb-room 2>/dev/null || true; echo "Programm und Daten sind entfernt."
else echo "Das Programm ist entfernt. Die Daten liegen noch unter /var/lib/pgb-room-control."; fi
