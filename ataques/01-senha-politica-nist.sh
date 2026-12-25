#!/usr/bin/env bash
# ==============================================================================
# Ataque #1 - Senha fraca / politica NIST e credencial hardcoded (OWASP A04:2025)
# O que tenta fazer:
#   1. Tenta cadastrar conta ficticia com senha curta (< 8 chars) e senha comum.
#   2. Tenta autenticar na conta admin@gmail.com usando senha hardcoded antiga.
# Resultado esperado na branch "antes": 201 (aceita senha fraca) e 200 (login admin).
# Resultado esperado na branch "main": 400 (rejeitada pela politica NIST) e 401.
# ==============================================================================
BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"

echo "[1/3] Testando cadastro com senha curta (7 chars)..."
curl -s -i -X POST "$BASE_URL/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Teste Fraco","email":"fraca_nist@itaimvende.local","password":"123456a"}' | head -n 15

echo -e "\n[2/3] Testando cadastro com senha comum da blocklist..."
curl -s -i -X POST "$BASE_URL/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Teste Comum","email":"comum_nist@itaimvende.local","password":"password123"}' | head -n 15

echo -e "\n[3/3] Testando login admin com credencial hardcoded..."
curl -s -i -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@gmail.com","password":"admin"}' | head -n 15
