import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { fileURLToPath } from 'url';
import prisma from '../../src/config/prisma.js';
import { ENV } from '../../src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');
const BASE_URL = process.env.TEST_API_URL || 'http://localhost:3000/api/v1';
const ORIGIN_URL = BASE_URL.replace(/\/api\/v1\/?$/, '');

function extractCookie(setCookies, name) {
  for (const header of setCookies || []) {
    if (header.startsWith(`${name}=`)) {
      return header.split(';')[0].slice(name.length + 1);
    }
  }
  return '';
}

function getSetCookies(res) {
  return typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
}

describe('Suite OWASP Top 10:2025 — Testes Automatizados de Seguranca (10 Vulnerabilidades)', () => {
  const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  let userA = null;
  let userB = null;
  let adminUser = null;
  let tokenA = '';
  let tokenB = '';
  let tokenAdmin = '';
  let testProduct = null;
  let testReport = null;

  before(async () => {
    const hash = await bcrypt.hash(`StrongTestPass_${uid}!`, 10);
    userA = await prisma.user.create({
      data: {
        name: 'Sec User A',
        username: `sec_user_a_${uid}`,
        email: `sec_user_a_${uid}@itaimvende.local`,
        password: hash,
        role: 'BUYER',
        status: 'ACTIVE',
      },
    });
    userB = await prisma.user.create({
      data: {
        name: 'Sec User B',
        username: `sec_user_b_${uid}`,
        email: `sec_user_b_${uid}@itaimvende.local`,
        password: hash,
        role: 'BUYER',
        status: 'ACTIVE',
      },
    });
    adminUser = await prisma.user.create({
      data: {
        name: 'Sec Admin',
        username: `sec_admin_${uid}`,
        email: `sec_admin_${uid}@itaimvende.local`,
        password: hash,
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });

    tokenA = jwt.sign({ userId: userA.id, id: userA.id, role: 'BUYER', email: userA.email, tv: 0 }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '15m' });
    tokenB = jwt.sign({ userId: userB.id, id: userB.id, role: 'BUYER', email: userB.email, tv: 0 }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '15m' });
    tokenAdmin = jwt.sign({ userId: adminUser.id, id: adminUser.id, role: 'ADMIN', email: adminUser.email, tv: 0 }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '15m' });

    const cat = await prisma.category.findFirst();
    testProduct = await prisma.product.create({
      data: {
        title: `Produto Seguranca ${uid}`,
        slug: `produto-seguranca-${uid}`,
        description: 'Produto ficticio para testes de seguranca.',
        price: 100,
        condition: 'NOVO',
        status: 'ATIVO',
        sellerId: userB.id,
        categoryId: cat?.id || null,
      },
    });

    testReport = await prisma.report.create({
      data: {
        productId: testProduct.id,
        reporterId: userA.id,
        reason: 'SPAM',
        description: 'Denuncia privada do usuario A',
        status: 'PENDING',
      },
    });
  });

  after(async () => {
    if (testReport?.id) await prisma.report.delete({ where: { id: testReport.id } }).catch(() => {});
    if (testProduct?.id) await prisma.product.delete({ where: { id: testProduct.id } }).catch(() => {});
    for (const u of [userA, userB, adminUser]) {
      if (u?.id) await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
    await prisma.$disconnect().catch(() => {});
  });

  it('#1 (A04) Deve rejeitar senha fraca (<8 chars) e senha comum no cadastro, e nao conter senhas hardcoded', async () => {
    const resShort = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Fraca', email: `weak_${uid}@itaimvende.local`, password: '123456a' }),
    });
    assert.equal(resShort.status, 400, 'Senha com menos de 8 caracteres deve ser rejeitada');

    const resCommon = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Comum', email: `common_${uid}@itaimvende.local`, password: 'password123' }),
    });
    assert.equal(resCommon.status, 400, 'Senha comum da blocklist deve ser rejeitada');

    // Garante que senhas hardcoded de admin foram removidas do codigo
    const authIdentity = fs.readFileSync(path.join(ROOT_DIR, 'backend/src/services/auth/auth.identity.service.js'), 'utf8');
    const authProfile = fs.readFileSync(path.join(ROOT_DIR, 'backend/src/services/auth/auth.profile.service.js'), 'utf8');
    const loginPainel = fs.readFileSync(path.join(ROOT_DIR, 'frontend/js/pages/admin/login-painel.js'), 'utf8');
    assert.equal(authIdentity.includes("password === 'admin123'"), false);
    assert.equal(authProfile.includes("currentPassword === 'admin123'"), false);
    assert.equal(loginPainel.includes('SENHA_MESTRA_DEV'), false);
    assert.equal(loginPainel.includes('senhaPadrao'), false);
  });

  it('#2 (A01) IDOR: usuario anonimo (401) e Usuario B (403) nao devem acessar ticket de denuncia do Usuario A', async () => {
    const resAnon = await fetch(`${BASE_URL}/reports/ticket/${testReport.id}`);
    assert.equal(resAnon.status, 401, 'Acesso anonimo ao ticket deve retornar 401');

    const resOther = await fetch(`${BASE_URL}/reports/ticket/${testReport.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(resOther.status, 403, 'Usuario B nao pode ler ticket do Usuario A');

    const resOwner = await fetch(`${BASE_URL}/reports/ticket/${testReport.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(resOwner.status, 200, 'Autor da denuncia deve acessar o proprio ticket');

    const resAdmin = await fetch(`${BASE_URL}/reports/ticket/${testReport.id}`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert.equal(resAdmin.status, 200, 'ADMIN deve acessar qualquer ticket');
  });

  it('#3 (A01) Rota administrativa /system/status deve negar acesso sem token (401) e para BUYER (403), mesmo em localhost', async () => {
    const resAnon = await fetch(`${BASE_URL}/system/status`);
    assert.equal(resAnon.status, 401, 'Bypass de loopback deve estar removido');

    const resBuyer = await fetch(`${BASE_URL}/system/status`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(resBuyer.status, 403, 'Usuario comum deve receber 403 em /system/status');

    const resAdmin = await fetch(`${BASE_URL}/system/status`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert.equal(resAdmin.status, 200, 'ADMIN autenticado deve acessar /system/status');
  });

  it('#4 (A05) SQL Injection deve falhar no login e na busca de produtos', async () => {
    const resLogin = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: "' OR '1'='1", password: "' OR '1'='1" }),
    });
    assert.ok([400, 401].includes(resLogin.status), `Esperado 400/401, recebido ${resLogin.status}`);

    const resSearch = await fetch(`${BASE_URL}/products?search=${encodeURIComponent("' OR '1'='1")}`);
    assert.equal(resSearch.status, 200);
    const json = await resSearch.json();
    assert.equal(Array.isArray(json.data), true);
    assert.equal(json.data.length, 0, 'Payload SQLi nao deve retornar produtos');
  });

  it('#5 (A05) XSS: Content-Security-Policy deve estar ativa e tags <script> devem ser sanitizadas', async () => {
    const resHome = await fetch(`${ORIGIN_URL}/`);
    const csp = resHome.headers.get('content-security-policy');
    assert.ok(csp && csp.includes("default-src 'self'"), 'CSP deve estar ativa no servidor');

    const resProd = await fetch(`${BASE_URL}/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: 'Anuncio <script>alert(1)</script> Limpo',
        description: 'Desc <img src=x onerror=alert(1)> segura',
        price: 25,
      }),
    });
    assert.equal(resProd.status, 201);
    const json = await resProd.json();
    const saved = json.data || json.product || {};
    assert.equal(String(saved.title || '').includes('<script'), false, 'Script deve ser removido');
    if (saved.id) {
      await prisma.product.delete({ where: { id: saved.id } }).catch(() => {});
    }
  });

  it('#6 (A07) Anti-enumeracao em forgot-password deve devolver mensagens identicas', async () => {
    const rExist = await fetch(`${BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: userA.email }),
    }).then((r) => r.json());

    const rMiss = await fetch(`${BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `naoexiste_${uid}@itaimvende.local` }),
    }).then((r) => r.json());

    assert.equal(rExist.message, rMiss.message, 'Mensagens de forgot-password devem ser identicas');
  });

  it('#7 (A07) Cookie HttpOnly/SameSite e revogacao de sessao no servidor apos logout', async () => {
    const reg = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Logout Test',
        email: `logout_${uid}@itaimvende.local`,
        password: `LogoutPass_${uid}!`,
      }),
    });
    assert.equal(reg.status, 201);
    const setCookies = getSetCookies(reg);
    const refreshCookie = setCookies.find((c) => c.startsWith('itaim_refresh='));
    assert.ok(refreshCookie, 'Servidor deve emitir cookie itaim_refresh');
    assert.ok(/HttpOnly/i.test(refreshCookie), 'Cookie refresh deve ser HttpOnly');
    assert.ok(/SameSite=Lax/i.test(refreshCookie), 'Cookie refresh deve ter SameSite=Lax');

    const regJson = await reg.json();
    const accessToken = regJson.token;

    const meBefore = await fetch(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(meBefore.status, 200);

    const logoutRes = await fetch(`${BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(logoutRes.status, 200);

    const meAfter = await fetch(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(meAfter.status, 401, 'Access token copiado deve ser rejeitado apos logout');

    if (regJson.user?.id) {
      await prisma.user.delete({ where: { id: regJson.user.id } }).catch(() => {});
    }
  });

  it('#8 (CSRF) POST /auth/refresh deve bloquear origem externa e ausencia de X-CSRF-Token', async () => {
    const resNoCsrf = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { Origin: 'https://atacante.exemplo' },
    });
    assert.equal(resNoCsrf.status, 403, 'Requisicao CSRF sem token/origem invalida deve receber 403');
  });

  it('#9 (A07/A04) JWT deve rejeitar alg:none, adulterado, nao vazar error e detectar reuso de refresh', async () => {
    const h = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const p = Buffer.from(JSON.stringify({ id: userA.id, role: 'ADMIN' })).toString('base64url');
    const rNone = await fetch(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${h}.${p}.` },
    });
    assert.equal(rNone.status, 401);

    const rTampered = await fetch(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${tokenA.slice(0, -4)}XXXX` },
    });
    assert.equal(rTampered.status, 401);
    const jTampered = await rTampered.json();
    assert.equal(Boolean(jTampered.error), false, 'Nao deve vazar error.message interno do JWT');

    // Testa rotacao e deteccao de reuso do refresh token
    const reg = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Refresh Rotate',
        email: `refresh_${uid}@itaimvende.local`,
        password: `RefreshPass_${uid}!`,
      }),
    });
    const cookies = getSetCookies(reg);
    const oldRefresh = extractCookie(cookies, 'itaim_refresh');
    const csrf = extractCookie(cookies, 'itaim_csrf');
    const regJson = await reg.json();

    const rot1 = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: {
        Cookie: `itaim_refresh=${oldRefresh}; itaim_csrf=${csrf}`,
        'X-CSRF-Token': csrf,
      },
    });
    assert.equal(rot1.status, 200, 'Primeira rotacao deve funcionar');

    const rot2 = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: {
        Cookie: `itaim_refresh=${oldRefresh}; itaim_csrf=${csrf}`,
        'X-CSRF-Token': csrf,
      },
    });
    assert.equal(rot2.status, 401, 'Reuso de refresh token antigo deve ser bloqueado');

    if (regJson.user?.id) {
      await prisma.user.delete({ where: { id: regJson.user.id } }).catch(() => {});
    }
  });

  it('#10 (A02/A10) Respostas de erro nao devem expor stack trace e cabecalhos de seguranca devem estar ativos', async () => {
    const resHome = await fetch(`${ORIGIN_URL}/`);
    assert.equal(resHome.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(resHome.headers.get('x-frame-options'), 'DENY');
    assert.ok(resHome.headers.get('content-security-policy'), 'CSP deve estar ativa');

    const resErr = await fetch(`${BASE_URL}/reviews/user/nao-existe-id-teste`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ rating: 5, comment: 'teste' }),
    });
    const jsonErr = await resErr.json();
    assert.equal(Boolean(jsonErr.stack), false, 'Stack trace nao deve ser exposto na resposta HTTP');
  });
});
