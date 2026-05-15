#!/usr/bin/env bash
# Classe les exports CM depuis inbox/ vers courant/ ou epargne/
# selon IBAN / numéro de compte / nom de fichier.
#
# Usage (depuis la racine du projet) :
#   cp ~/Téléchargements/* data/imports/credit-mutuel/inbox/
#   bash integrations/credit-mutuel/organize-inbox.sh

set -euo pipefail

ROOT="${CM_IMPORT_ROOT:-data/imports/credit-mutuel}"
INBOX="${ROOT}/inbox"
COURANT="${ROOT}/courant"
EPARGNE="${ROOT}/epargne"
IBAN_COURANT="FR7610278073360002055620143"
NUM_COURANT="00020556201"
NUM_EPARGNE="00020556203"

mkdir -p "$INBOX" "$COURANT" "$EPARGNE"

shopt -s nullglob
files=("$INBOX"/*)
if [[ ${#files[@]} -eq 0 ]]; then
  echo "Rien dans $INBOX — y copier les téléchargements CM d'abord."
  exit 0
fi

for f in "${files[@]}"; do
  [[ -f "$f" ]] || continue
  base=$(basename "$f")
  sample=$(head -c 8000 "$f" 2>/dev/null || true)
  dest=""

  if grep -qF "$IBAN_COURANT" "$f" 2>/dev/null || grep -qF "$NUM_COURANT" "$f" 2>/dev/null || echo "$base" | grep -qF "$NUM_COURANT"; then
    dest="$COURANT"
  elif grep -qF "$NUM_EPARGNE" "$f" 2>/dev/null || echo "$base" | grep -qF "$NUM_EPARGNE" || echo "$base $sample" | grep -qiE 'epargne|cmep|livret'; then
    dest="$EPARGNE"
  elif echo "$base" | grep -qiE 'courant|_cm[^e]'; then
    dest="$COURANT"
  elif echo "$base" | grep -qiE 'epargne|cmep|livret'; then
    dest="$EPARGNE"
  fi

  if [[ -z "$dest" ]]; then
    echo "?  $base — laissé dans inbox (compte non détecté)"
    continue
  fi
  echo "→  $base → $dest/"
  mv -n "$f" "$dest/"
done

echo ""
echo "Terminé. Lancer : node integrations/credit-mutuel/inspect.js"
