#!/usr/bin/env bash
# ==============================================================================
# Ataque #5 - XSS Armazenado e ausencia de CSP (OWASP A05:2025)
# O que tenta fazer:
#   1. Verifica se o cabecalho Content-Security-Policy esta ativo na raiz (/).
#   2. Envia payload <script>alert(1)</script> na criacao de anuncio.
# Uso: ./05-xss-armazenado.sh [TOKEN_USUARIO]
# Resultado esperado na branch "antes": CSP ausente.
# Resultado esperado na branch "main": CSP ativa e payload <script> neutralizado.
# ==============================================================================
BASE_URL="${BASE_URL:-http://localhost:3000}"
TOKEN="${1:-}"

echo "[1/2] Verificando header Content-Security-Policy em /..."
curl -s -I "$BASE_URL/" | grep -iE "content-security-policy|x-frame-options|x-content-type-options"

if [ -n "$TOKEN" ]; then
  echo -e "\n[2/2] Enviando payload XSS no titulo de produto..."
  curl -s -i -X POST "$BASE_URL/api/v1/products" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d '{"title":"Item <script>alert(1)</script> XSS","description":"Teste <img src=x onerror=alert(1)>","price":50}' | head -n 20
else
  echo -e "\n[INFO] Informe um TOKEN JWT para testar gravacao do payload XSS."
fi
