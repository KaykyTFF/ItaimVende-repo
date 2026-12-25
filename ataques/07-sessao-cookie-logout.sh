#!/usr/bin/env bash
# ==============================================================================
# Ataque #7 - Sessao/Cookie inseguro e reuso de token apos logout (OWASP A07:2025)
# O que tenta fazer:
#   1. Inspeciona cabecalhos Set-Cookie retornados no login (HttpOnly, SameSite).
#   2. Chama POST /api/v1/auth/logout.
#   3. Tenta reusar o access token copiado em GET /api/v1/auth/me apos logout.
# Uso: ./07-sessao-cookie-logout.sh <EMAIL> <SENHA>
# Resultado esperado na branch "antes": sem Set-Cookie, /logout 404, reuso 200.
# Resultado esperado na branch "main": Set-Cookie HttpOnly/SameSite, /logout 200, reuso 401.
# ==============================================================================
BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"
EMAIL="${1:-teste@itaimvende.local}"
PASSWORD="${2:-SenhaForte_2026!}"

echo "[1/3] Login e verificacao de Set-Cookie..."
RESP=$(curl -s -i -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")
echo "$RESP" | grep -iE "^HTTP|^set-cookie"
TOKEN=$(echo "$RESP" | tail -n 1 | node -e "try{console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).token||'')}catch{}")

if [ -n "$TOKEN" ]; then
  echo -e "\n[2/3] Chamando POST /auth/logout..."
  curl -s -i -X POST "$BASE_URL/auth/logout" -H "Authorization: Bearer $TOKEN" | head -n 10

  echo -e "\n[3/3] Tentando reusar access token copiado apos logout..."
  curl -s -i "$BASE_URL/auth/me" -H "Authorization: Bearer $TOKEN" | head -n 10
fi
