#!/usr/bin/env bash
# Un solo repo, più progetti Netlify. Il nome del progetto (SITE_NAME, impostato da Netlify) sceglie il sito:
#   ninni-ernesto           → ninni-ernesto/sites/foto      (versione attuale)
#   ninni-ernesto-libera    → ninni-ernesto/sites/libera    (versione libera)
#   ninni-ernesto-ispirata  → ninni-ernesto/sites/ispirata  (versione ispirata a Luke & Nik)
#   NE_SITO=ninni           → ninni-ernesto/sites/ninni     (solo le foto di Ninni, pagamento Stripe)
#   qualsiasi altro         → PRISMA (radice del repo)
# Se il progetto ha la variabile NE_SITO (foto, libera, ispirata) vince lei: così si può
# cambiare il nome/indirizzo del progetto Netlify senza che si metta a pubblicare PRISMA.
set -euo pipefail
case "${NE_SITO:-}" in
  foto) SITE_NAME=ninni-ernesto ;;
  libera) SITE_NAME=ninni-ernesto-libera ;;
  ispirata) SITE_NAME=ninni-ernesto-ispirata ;;
  ninni) SITE_NAME=ninni-sansonne ;;
esac
case "${SITE_NAME:-}" in
  ninni-ernesto) SITO=foto ;;
  ninni-ernesto-libera) SITO=libera ;;
  ninni-ernesto-ispirata) SITO=ispirata ;;
  ninni-sansonne) SITO=ninni ;;
  *) SITO= ;;
esac
if [ -n "$SITO" ]; then
  cd ninni-ernesto
  npm ci --no-audit --no-fund
  npm run build -w "sites/$SITO"
  cd ..
  rm -rf dist
  cp -R "ninni-ernesto/sites/$SITO/dist" dist
  # sito Ninni: la funzione del pagamento Stripe (Netlify la cerca in netlify/functions), col listino di questa build
  if [ -f "ninni-ernesto/sites/$SITO/netlify/checkout.mts" ]; then
    mkdir -p netlify/functions
    cp "ninni-ernesto/sites/$SITO/netlify/checkout.mts" netlify/functions/checkout.mts
    cp dist/listino.json netlify/functions/listino.json
  fi
else
  npm run build
fi
