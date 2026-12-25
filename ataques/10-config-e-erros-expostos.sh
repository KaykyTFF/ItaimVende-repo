#!/usr/bin/env bash
# ==============================================================================
# Ataque #10 - Configuracao insegura, erros expostos e segredos (OWASP A02/A10:2025)
# O que tenta fazer:
#   1. Verifica cabecalhos de seguranca (CSP, X-Frame-Options, X-Content-Type-Options).
#   2. Provoca erro em rota autenticada e verifica se stack trace e retornado.
#   3. Busca mencoes a arquivos .env rastreados no Git.
# Resultado esperado na branch "antes": stack exposto=true, CSP ausente.
# Resultado esperado na branch "main": stack ausente, CSP ativa, X-Frame-Options: DENY.
# ==============================================================================
BASE_URL="${BASE_URL:-http://localhost:3000}"

echo "[1/3] Cabecalhos de seguranca em /..."
curl -s -I "$BASE_URL/" | grep -iE "content-security-policy|x-frame-options|x-content-type-options|referrer-policy"

echo -e "\n[2/3] Provocando erro com JSON malformado..."
curl -s -i -X POST "$BASE_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{json_invalido' | head -n 15

echo -e "\n[3/3] Verificando arquivos .env no indice do Git..."
git ls-files | grep -E "(^|/)\.env($|\.)" | grep -v "\.example$" || echo "Nenhum .env sensivel rastreado no Git (OK)."
