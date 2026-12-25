/**
 * Script de captura de evidencias tecnicas (ANTES vs DEPOIS)
 * Executa exclusivamente contra http://localhost:3000 e dados ficticios no PostgreSQL local.
 */
import fs from 'fs';
import path from 'path';
import jwt from '../../backend/node_modules/jsonwebtoken/index.js';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BASE_URL = 'http://localhost:3000/api/v1';

async function req(endpoint, options = {}) {
  try {
    const res = await fetch(`${BASE_URL}${endpoint}`, options);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, headers: Object.fromEntries(res.headers.entries()), text, json };
  } catch (err) {
    return { status: 0, headers: {}, text: err.message, json: null };
  }
}

async function main() {
  const mode = process.argv[2] || 'antes';
  const out = [];
  const log = (line) => {
    console.log(line);
    out.push(line);
  };

  log(`================================================================`);
  log(`EVIDENCIA DE SEGURANCA - MODO: ${mode.toUpperCase()}`);
  log(`Data: ${new Date().toISOString()} | Alvo: ${BASE_URL}`);
  log(`================================================================\n`);

  // #01 Politica de senha (6 chars / senha comum) e admin hardcoded
  log('[#1 Senha / Hash / NIST - A04]');
  const regWeak = await req('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Teste Senha Fraca',
      email: `fraca_${Date.now()}@itaimvende.local`,
      password: '123456a',
    }),
  });
  log(`  POST /auth/register (senha "123456a", 7 chars) -> HTTP ${regWeak.status} | msg=${regWeak.json?.message || regWeak.text.slice(0, 100)}`);
  const adminHardcoded = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@gmail.com', password: 'admin' }),
  });
  log(`  POST /auth/login (admin hardcoded "admin") -> HTTP ${adminHardcoded.status} | msg=${adminHardcoded.json?.message || adminHardcoded.text.slice(0, 100)}`);

  // Cria 2 usuarios ficticios para #2 IDOR e #7 Logout
  const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const emailA = `sec_a_${uid}@itaimvende.local`;
  const emailB = `sec_b_${uid}@itaimvende.local`;
  const pwd = `SecPass_${uid}!`;

  const regA = await req('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Usuario A Ficticio', email: emailA, password: pwd, role: 'BUYER' }),
  });
  const regB = await req('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Usuario B Ficticio', email: emailB, password: pwd, role: 'BUYER' }),
  });
  const tokenA = regA.json?.token || '';
  const tokenB = regB.json?.token || '';
  const cookieA = regA.headers['set-cookie'] || '';

  // #02 IDOR em GET /reports/ticket/:protocolOrId
  log('\n[#2 IDOR - A01]');
  const prodsRes = await req('/products?limit=1');
  const firstProdId = prodsRes.json?.data?.[0]?.id;
  if (firstProdId && tokenA) {
    const repRes = await req(`/reports/${firstProdId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ reason: 'SPAM', description: 'Denuncia privada do usuario A' }),
    });
    const ticketId = repRes.json?.ticket?.protocol || repRes.json?.protocol || repRes.json?.report?.id || repRes.json?.data?.id;
    const idorAnon = await req(`/reports/ticket/${ticketId}`);
    const idorUserB = await req(`/reports/ticket/${ticketId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    log(`  POST /reports/:productId (User A) -> HTTP ${repRes.status} | ticket=${ticketId}`);
    log(`  GET /reports/ticket/${ticketId} (anonimo) -> HTTP ${idorAnon.status}`);
    log(`  GET /reports/ticket/${ticketId} (User B) -> HTTP ${idorUserB.status}`);
  } else {
    log('  [AVISO] Nao foi possivel testar ticket IDOR (sem produto ou tokenA).');
  }

  // #03 Rota administrativa sem checagem / bypass loopback
  log('\n[#3 Rota administrativa / Bypass loopback - A01]');
  const sysAnon = await req('/system/status');
  const sysBuyer = await req('/system/status', {
    headers: tokenA ? { Authorization: `Bearer ${tokenA}` } : {},
  });
  log(`  GET /system/status (sem token, localhost) -> HTTP ${sysAnon.status}`);
  log(`  GET /system/status (com token BUYER) -> HTTP ${sysBuyer.status}`);

  // #04 SQL Injection
  log('\n[#4 SQL Injection - A05]');
  const sqliLogin = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: "' OR '1'='1", password: "' OR '1'='1" }),
  });
  const sqliSearch = await req(`/products?search=${encodeURIComponent("' OR '1'='1")}`);
  log(`  POST /auth/login ("' OR '1'='1") -> HTTP ${sqliLogin.status}`);
  log(`  GET /products?search="' OR '1'='1" -> HTTP ${sqliSearch.status} | resultados=${Array.isArray(sqliSearch.json?.data) ? sqliSearch.json.data.length : 'N/A'}`);

  // #05 XSS Armazenado & CSP
  log('\n[#5 XSS Armazenado & CSP - A05]');
  const homeRes = await fetch('http://localhost:3000/');
  const cspHeader = homeRes.headers.get('content-security-policy');
  log(`  Header Content-Security-Policy em / -> ${cspHeader ? 'PRESENTE (' + cspHeader.slice(0, 70) + '...)' : 'AUSENTE'}`);
  if (tokenA) {
    const xssProd = await req('/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: 'Item <script>alert(1)</script> Teste',
        description: 'Descricao com <img src=x onerror=alert(1)> payload',
        price: 10,
      }),
    });
    log(`  POST /products (payload XSS) -> HTTP ${xssProd.status} | title_salvo="${xssProd.json?.data?.title || xssProd.json?.product?.title || ''}"`);
  }

  // #06 Enumeracao de usuarios e forca bruta
  log('\n[#6 Forca bruta e enumeracao - A07]');
  const fpExist = await req('/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: emailA }),
  });
  const fpMiss = await req('/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'naoexiste_xyz_999@itaimvende.local' }),
  });
  log(`  forgot-password (existente) -> HTTP ${fpExist.status} | msg="${fpExist.json?.message}"`);
  log(`  forgot-password (inexistente) -> HTTP ${fpMiss.status} | msg="${fpMiss.json?.message}"`);
  log(`  Mensagens identicas (anti-enumeracao): ${fpExist.json?.message === fpMiss.json?.message ? 'SIM' : 'NAO (VULNERAVEL)'}`);

  // #07 Sessao / Cookie / Logout
  log('\n[#7 Sessao / Cookie / Logout - A07]');
  log(`  Set-Cookie no register/login -> ${cookieA ? cookieA : 'AUSENTE (apenas token JSON/localStorage)'}`);
  const logoutRes = await req('/auth/logout', {
    method: 'POST',
    headers: tokenA ? { Authorization: `Bearer ${tokenA}` } : {},
  });
  const meAfterLogout = await req('/auth/me', {
    headers: tokenA ? { Authorization: `Bearer ${tokenA}` } : {},
  });
  log(`  POST /auth/logout -> HTTP ${logoutRes.status}`);
  log(`  GET /auth/me (reusando access token apos logout) -> HTTP ${meAfterLogout.status}`);

  // #08 CSRF
  log('\n[#8 CSRF em mutacao baseada em cookie]');
  const csrfEndpoint = await req('/auth/csrf-token');
  const refreshNoCsrf = await req('/auth/refresh', {
    method: 'POST',
    headers: { Origin: 'https://atacante.exemplo' },
  });
  log(`  GET /auth/csrf-token -> HTTP ${csrfEndpoint.status}`);
  log(`  POST /auth/refresh (sem X-CSRF-Token, Origin externo) -> HTTP ${refreshNoCsrf.status}`);

  // #09 JWT fraco (alg: none) e refresh token
  log('\n[#9 JWT fraco / alg: none / Refresh - A07, A04]');
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify({ id: regA.json?.user?.id || 'fake', role: 'ADMIN' })).toString('base64url');
  const algNoneToken = `${headerB64}.${payloadB64}.`;
  const algNoneRes = await req('/auth/me', {
    headers: { Authorization: `Bearer ${algNoneToken}` },
  });
  const tamperedRes = await req('/auth/me', {
    headers: { Authorization: `Bearer ${tokenA.slice(0, -4)}XXXX` },
  });
  const jwtLibCheck = jwt.decode(tokenA);
  log(`  GET /auth/me (alg: none) -> HTTP ${algNoneRes.status}`);
  log(`  GET /auth/me (token adulterado) -> HTTP ${tamperedRes.status} | campo error exposto=${Boolean(tamperedRes.json?.error)}`);
  log(`  exp do token (segundos de vida): ${jwtLibCheck?.exp && jwtLibCheck?.iat ? jwtLibCheck.exp - jwtLibCheck.iat : 'N/A'}`);

  // #10 Configuracao e erros expostos
  log('\n[#10 Configuracao e erros expostos - A02, A10]');
  const badJsonRes = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{json_invalido',
  });
  const badUuidReview = await req('/reviews/user/nao-existe-id-teste', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ rating: 5, comment: 'teste' }),
  });
  const xContentType = homeRes.headers.get('x-content-type-options');
  const xFrame = homeRes.headers.get('x-frame-options');
  log(`  Headers seguranca -> X-Content-Type-Options=${xContentType || 'AUSENTE'} | X-Frame-Options=${xFrame || 'AUSENTE'}`);
  log(`  POST /auth/login (JSON invalido) -> HTTP ${badJsonRes.status} | stack exposto=${Boolean(badJsonRes.json?.stack)}`);
  log(`  POST /reviews/user/invalido -> HTTP ${badUuidReview.status} | stack exposto=${Boolean(badUuidReview.json?.stack)}`);

  const outPath = path.join(__dirname, `${mode}.txt`);
  fs.writeFileSync(outPath, out.join('\n') + '\n', 'utf8');
  console.log(`\nEvidencia salva em: ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
