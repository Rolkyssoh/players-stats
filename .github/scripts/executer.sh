#!/usr/bin/env bash
# Exécute une commande. En cas d'échec, ses dernières lignes deviennent une annotation :
# l'erreur se lit sur la page du job, sans ouvrir le journal.
set -uo pipefail
journal=$(mktemp)
"$@" 2>&1 | tee "$journal"
code=${PIPESTATUS[0]}
if [ "$code" -ne 0 ]; then
  fin=$(tail -n 40 "$journal" | sed -e $'s/\x1b\\[[0-9;]*[A-Za-z]//g' -e 's/%/%25/g' | tr -d '\r' | awk 'NR > 1 { printf "%%0A" } { printf "%s", $0 }')
  echo "::error title=Échec (code $code)::Commande : $*%0A$fin"
fi
exit "$code"
