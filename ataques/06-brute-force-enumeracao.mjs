#!/usr/bin/env node
/**
 * Ataque #6 - Forca bruta no login e enumeracao de usuarios (OWASP A07:2025)
 * O que tenta fazer:
 *   1. Compara a resposta de /auth/forgot-password para e-mail existente vs inexistente.
 *   2. Dispara multiplas tentativas de senha errada contra /auth/login ate acionar bloqueio (HTTP 429).
 * Uso: node ataques/06-brute-force-enumeracao.mjs [email_existente]
 */
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000/api/v1';
const EXISTING_EMAIL = process.argv[2] || 'admin@gmail.com';
const MISSING_EMAIL = 'nao_existe_teste_999@itaimvende.local';

async function main() {
  console.log('[1/2] Testando enumeracao em POST /auth/forgot-password...');
  const r1 = await fetch(`${BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EXISTING_EMAIL }),
  }).then((r) => r.json());

  const r2 = await fetch(`${BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: MISSING_EMAIL }),
  }).then((r) => r.json());

  console.log('  Existente  :', r1.message);
  console.log('  Inexistente:', r2.message);
  console.log('  Identicas? :', r1.message === r2.message ? 'SIM (PROTEGIDO)' : 'NAO (VULNERAVEL)');

  console.log('\n[2/2] Simulando forca bruta (15 senhas) em POST /auth/login...');
  const counts = {};
  for (let i = 1; i <= 15; i++) {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alvo_bruteforce@itaimvende.local', password: `tentativa_${i}` }),
    });
    counts[res.status] = (counts[res.status] || 0) + 1;
    console.log(`  Tentativa ${String(i).padStart(2, '0')}: HTTP ${res.status}`);
  }
  console.log('  Resumo status HTTP:', counts);
}

main();
