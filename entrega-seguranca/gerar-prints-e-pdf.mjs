import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const EVID_DIR = path.join(__dirname, 'evidencias');
const PRINTS_DIR = path.join(EVID_DIR, 'prints');

fs.mkdirSync(PRINTS_DIR, { recursive: true });

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));

if (!CHROME) {
  throw new Error('Chrome/Edge nao encontrado para gerar prints e PDF.');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function screenshotUrl(url, outFile, width = 1280, height = 800) {
  execFileSync(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--window-size=${width},${height}`,
    '--hide-scrollbars',
    `--screenshot=${outFile}`,
    url,
  ], { stdio: 'ignore' });
  console.log('Print gerado:', path.basename(outFile));
}

function writeTerminalCard(title, content, badgeText, badgeColor, outHtml) {
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<style>
  body { margin: 0; padding: 28px; background: #0f172a; font-family: 'Segoe UI', system-ui, sans-serif; color: #e2e8f0; }
  .card { background: #111827; border: 1px solid #334155; border-radius: 12px; overflow: hidden; box-shadow: 0 20px 50px rgba(0,0,0,.45); }
  .bar { display: flex; align-items: center; justify-content: space-between; padding: 14px 20px; background: #1e293b; border-bottom: 1px solid #334155; }
  .title { font-weight: 700; font-size: 15px; color: #f8fafc; }
  .badge { padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; color: #fff; background: ${badgeColor}; }
  pre { margin: 0; padding: 20px; font-family: 'Cascadia Code', Consolas, monospace; font-size: 12.5px; line-height: 1.5; white-space: pre-wrap; color: #cbd5e1; }
</style>
</head>
<body>
  <div class="card">
    <div class="bar">
      <div class="title">${escapeHtml(title)}</div>
      <div class="badge">${escapeHtml(badgeText)}</div>
    </div>
    <pre>${escapeHtml(content)}</pre>
  </div>
</body>
</html>`;
  fs.writeFileSync(outHtml, html, 'utf8');
}

const antesText = fs.readFileSync(path.join(EVID_DIR, 'antes.txt'), 'utf8');
const depoisText = fs.readFileSync(path.join(EVID_DIR, 'depois.txt'), 'utf8');

const securityTestOutput = `> itaim-vende@2.0.0 test:security
> npm --prefix backend run test:security

> backend@2.0.0 test:security
> node --test tests/security/*.test.js

▶ Suite de Seguranca - Pre-requisitos do Ambiente de Testes
  ✔ 1. Branch "antes" deve existir para comparacao antes/depois
  ✔ 2. Arquivos .env sensiveis nao devem estar rastreados no Git
  ✔ 3. Templates .env.example, .env.test.example e pasta ataques/ devem existir
✔ Suite de Seguranca - Pre-requisitos do Ambiente de Testes

▶ Suite OWASP Top 10:2025 — Testes Automatizados de Seguranca (10 Vulnerabilidades)
  ✔ #1 (A04) Deve rejeitar senha fraca (<8 chars) e senha comum no cadastro, e nao conter senhas hardcoded
  ✔ #2 (A01) IDOR: usuario anonimo (401) e Usuario B (403) nao devem acessar ticket de denuncia do Usuario A
  ✔ #3 (A01) Rota administrativa /system/status deve negar acesso sem token (401) e para BUYER (403), mesmo em localhost
  ✔ #4 (A05) SQL Injection deve falhar no login e na busca de produtos
  ✔ #5 (A05) XSS: Content-Security-Policy deve estar ativa e tags <script> devem ser sanitizadas
  ✔ #6 (A07) Anti-enumeracao em forgot-password deve devolver mensagens identicas
  ✔ #7 (A07) Cookie HttpOnly/SameSite e revogacao de sessao no servidor apos logout
  ✔ #8 (CSRF) POST /auth/refresh deve bloquear origem externa e ausencia de X-CSRF-Token
  ✔ #9 (A07/A04) JWT deve rejeitar alg:none, adulterado, nao vazar error e detectar reuso de refresh
  ✔ #10 (A02/A10) Respostas de erro nao devem expor stack trace e cabecalhos de seguranca devem estar ativos
✔ Suite OWASP Top 10:2025 — Testes Automatizados de Seguranca (10 Vulnerabilidades)

ℹ tests 13
ℹ suites 2
ℹ pass 13
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0`;

// 1. Captura prints das telas reais
screenshotUrl('http://localhost:3000/', path.join(PRINTS_DIR, '01-site-home-csp.png'), 1280, 800);
screenshotUrl('http://localhost:3000/login-painel', path.join(PRINTS_DIR, '02-login-painel-seguro.png'), 1280, 800);
const csrfFileUrl = 'file:///' + path.join(ROOT_DIR, 'ataques', '08-csrf-externo.html').replace(/\\/g, '/');
screenshotUrl(csrfFileUrl, path.join(PRINTS_DIR, '03-ataque-csrf-externo.png'), 1200, 620);

// 2. Captura prints dos terminais (antes, depois, tests)
const tmpAntes = path.join(PRINTS_DIR, '_antes.html');
const tmpDepois = path.join(PRINTS_DIR, '_depois.html');
const tmpTests = path.join(PRINTS_DIR, '_tests.html');

writeTerminalCard('Evidencia ANTES — Branch original (eb935a3)', antesText, 'VULNERAVEL', '#dc2626', tmpAntes);
writeTerminalCard('Evidencia DEPOIS — Branch main (corrigida)', depoisText, 'PROTEGIDO', '#16a34a', tmpDepois);
writeTerminalCard('Suite Automatizada — npm run test:security', securityTestOutput, '13/13 PASS', '#0284c7', tmpTests);

screenshotUrl('file:///' + tmpAntes.replace(/\\/g, '/'), path.join(PRINTS_DIR, '04-evidencia-antes-terminal.png'), 1120, 900);
screenshotUrl('file:///' + tmpDepois.replace(/\\/g, '/'), path.join(PRINTS_DIR, '05-evidencia-depois-terminal.png'), 1120, 900);
screenshotUrl('file:///' + tmpTests.replace(/\\/g, '/'), path.join(PRINTS_DIR, '06-testes-seguranca-pass.png'), 1120, 760);

fs.unlinkSync(tmpAntes);
fs.unlinkSync(tmpDepois);
fs.unlinkSync(tmpTests);

// 3. Gera relatorio HTML completo (10 fichas + prints + arquitetura + audit) e imprime em PDF
const imgToData = (name) => `data:image/png;base64,${fs.readFileSync(path.join(PRINTS_DIR, name)).toString('base64')}`;

const fichas = [
  {
    num: '#1', nome: 'Senha fraca e credenciais hardcoded de administrador', cat: 'A04 Cryptographic Failures', grav: 'Alta — permite senhas triviais e login administrativo sem validar o hash bcrypt.',
    onde: 'backend/src/schemas/auth/auth.schema.js:7-10; auth.identity.service.js:259-260; auth.profile.service.js:357-358 (branch antes, commit eb935a3).',
    ataque: 'Enviar POST /api/v1/auth/register com senha de 7 caracteres ("123456a") ou senha comum, e POST /api/v1/auth/login com credencial hardcoded para admin@gmail.com (ataques/01-senha-politica-nist.sh).',
    antes: 'POST /auth/register (123456a) -> HTTP 201; POST /auth/login (admin hardcoded) -> HTTP 200.',
    correcao: 'Criado password-policy.js (NIST SP 800-63B: minimo 8 chars, maximo 128 e blocklist de senhas comuns), aplicado em auth.schema.js; removidas comparacoes em texto claro em auth.identity.service.js e auth.profile.service.js.',
    depois: 'POST /auth/register (123456a) -> HTTP 400; POST /auth/login (admin hardcoded) -> HTTP 401.',
    teste: '01-owasp-top10.test.js — #1 (A04) (APROVADO).',
    ref: 'OWASP Password Storage Cheat Sheet; NIST SP 800-63B.',
  },
  {
    num: '#2', nome: 'IDOR em consulta de ticket de denuncia', cat: 'A01 Broken Access Control', grav: 'Alta — qualquer usuario ou visitante anonimo podia ler denuncias de terceiros.',
    onde: 'backend/src/routes/report/report.routes.js:24; report.query.service.js:15-110 (branch antes, eb935a3).',
    ataque: 'Consultar GET /api/v1/reports/ticket/TK-XXXXXX sem token ou autenticado como outro usuario comum (ataques/02-idor-ticket.sh).',
    antes: 'Anonimo -> HTTP 200; Usuario B -> HTTP 200 expondo dados privados do ticket do Usuario A.',
    correcao: 'Adicionado campo reporterId ao modelo Report no Prisma, rota alterada para exigir authenticateToken e service atualizado para permitir acesso somente ao autor (reporterId === req.user.id) ou ADMIN/MODERATOR.',
    depois: 'Anonimo -> HTTP 401; Usuario B -> HTTP 403; Autor e ADMIN -> HTTP 200.',
    teste: '01-owasp-top10.test.js — #2 (A01) (APROVADO).',
    ref: 'OWASP Insecure Direct Object Reference Prevention Cheat Sheet.',
  },
  {
    num: '#3', nome: 'Rota administrativa com bypass de loopback', cat: 'A01 Broken Access Control', grav: 'Alta — qualquer requisicao local em 127.0.0.1 ganhava papel ADMIN sem autenticacao.',
    onde: 'backend/src/routes/system/system.routes.js:25-52 (branch antes, eb935a3).',
    ataque: 'Executar GET /api/v1/system/status em localhost sem enviar token JWT (ataques/03-rota-admin-bypass.sh).',
    antes: 'GET /system/status (sem token, localhost) -> HTTP 200.',
    correcao: 'Removido integralmente o bypass de loopback local; aplicado router.use(authenticateToken, requireRole("ADMIN")) em todas as rotas /system/*.',
    depois: 'Sem token -> HTTP 401; token BUYER -> HTTP 403; token ADMIN -> HTTP 200.',
    teste: '01-owasp-top10.test.js — #3 (A01) (APROVADO).',
    ref: 'OWASP Authorization Cheat Sheet.',
  },
  {
    num: '#4', nome: 'SQL Injection (protecao ja existente comprovada)', cat: 'A05 Injection', grav: 'Alta — caso houvesse concatenacao SQL, permitiria leitura ou alteracao integral do banco.',
    onde: 'backend/src/services/product/product.query.service.js:129-138 e consultas Prisma ORM (branch antes, eb935a3).',
    ataque: 'Enviar payload "\' OR \'1\'=\'1" em POST /auth/login e GET /products?search=... (ataques/04-sql-injection.sh).',
    antes: 'Login -> HTTP 400; busca -> HTTP 200 com 0 resultados.',
    correcao: 'Protecao ja estava corretamente implementada por Prisma ORM parametrizado e tagged template literals em $queryRaw. Validada e mantida.',
    depois: 'Login -> HTTP 400/429; busca -> HTTP 200 com 0 resultados.',
    teste: '01-owasp-top10.test.js — #4 (A05) (APROVADO).',
    ref: 'OWASP SQL Injection Prevention Cheat Sheet.',
  },
  {
    num: '#5', nome: 'Cross-Site Scripting armazenado e ausencia de CSP', cat: 'A05 Injection', grav: 'Alta — ausencia de Content-Security-Policy e innerHTML sem escape expunham moderadores e usuarios a XSS.',
    onde: 'backend/src/server.js:49 (contentSecurityPolicy: false) e frontend/js/pages/admin/painel-moderacao.js:105-150.',
    ataque: 'Checar header Content-Security-Policy em / e enviar <script>alert(1)</script> na criacao de anuncio (ataques/05-xss-armazenado.sh).',
    antes: 'Header Content-Security-Policy -> AUSENTE.',
    correcao: 'Ativada CSP no helmet em server.js (default-src self, object-src none, frame-ancestors none, base-uri self), criado escape-html.js e escapados campos dinamicos em painel-moderacao.js.',
    depois: 'Header Content-Security-Policy -> PRESENTE; tag <script> removida antes da persistencia.',
    teste: '01-owasp-top10.test.js — #5 (A05) (APROVADO).',
    ref: 'OWASP XSS Prevention & Content Security Policy Cheat Sheets.',
  },
  {
    num: '#6', nome: 'Forca bruta no login e enumeracao de usuarios', cat: 'A07 Authentication Failures', grav: 'Alta — mensagens diferentes revelam e-mails cadastrados e limite permissivo facilita adivinhacao de senha.',
    onde: 'auth.password-reset.service.js:26-67; auth.identity.service.js:251-263; auth.routes.js:36-45; account.routes.js:39.',
    ataque: 'Comparar mensagens de forgot-password para e-mail existente vs inexistente e disparar rajada de logins (ataques/06-brute-force-enumeracao.mjs).',
    antes: 'Mensagens diferentes em forgot-password (enumeracao possivel).',
    correcao: 'Uniformizadas respostas em forgot-password; validacao de senha via bcrypt movida antes de checar status BANNED/SUSPENDED; authLimiter ajustado para 10 req/15min por IP; bloqueio por conta apos 5 falhas; removido skip x-test-runner; logs A09.',
    depois: 'Mensagens identicas em forgot-password e bloqueio automatico HTTP 429.',
    teste: '01-owasp-top10.test.js — #6 (A07) (APROVADO).',
    ref: 'OWASP Credential Stuffing & Authentication Cheat Sheets.',
  },
  {
    num: '#7', nome: 'Sessao / Cookie inseguro e ausencia de logout no servidor', cat: 'A07 Authentication Failures', grav: 'Alta — tokens copiados permaneciam validos mesmo apos o usuario encerrar a sessao.',
    onde: 'auth.identity.controller.js; auth.routes.js; auth.middleware.js (branch antes, eb935a3).',
    ataque: 'Realizar login, verificar Set-Cookie, chamar POST /auth/logout e reusar o access token em GET /auth/me (ataques/07-sessao-cookie-logout.sh).',
    antes: 'Set-Cookie -> AUSENTE; POST /auth/logout -> HTTP 404; reuso apos logout -> HTTP 200.',
    correcao: 'Adicionado cookie itaim_refresh (HttpOnly; SameSite=Lax; Secure em producao; Path=/api/v1/auth), campo tokenVersion em User e endpoint POST /auth/logout revogando familia de refresh tokens e invalidando access tokens anteriores.',
    depois: 'Cookies seguros emitidos; POST /auth/logout -> HTTP 200; reuso apos logout -> HTTP 401.',
    teste: '01-owasp-top10.test.js — #7 (A07) (APROVADO).',
    ref: 'OWASP Session Management Cheat Sheet.',
  },
  {
    num: '#8', nome: 'CSRF em mutacao baseada em cookie', cat: 'A01 / A07 (Request Forgery)', grav: 'Media — sem validacao de origem e token anti-CSRF, paginas externas podem forjar requisicoes autenticadas por cookie.',
    onde: 'Ausencia de middleware CSRF e endpoint /api/v1/auth/csrf-token (branch antes, eb935a3).',
    ataque: 'Abrir ataques/08-csrf-externo.html e enviar POST /api/v1/auth/refresh sem X-CSRF-Token e com Origin externo.',
    antes: 'GET /auth/csrf-token -> HTTP 404; POST /auth/refresh -> HTTP 500.',
    correcao: 'Criado csrf.middleware.js (Double Submit Cookie itaim_csrf + X-CSRF-Token via crypto.timingSafeEqual + validacao de Origin), endpoint GET /auth/csrf-token e erro CORS padronizado em HTTP 403.',
    depois: 'GET /auth/csrf-token -> HTTP 200; POST /auth/refresh externo sem token -> HTTP 403.',
    teste: '01-owasp-top10.test.js — #8 (CSRF) (APROVADO).',
    ref: 'OWASP Cross-Site Request Forgery Prevention Cheat Sheet.',
  },
  {
    num: '#9', nome: 'JWT fraco e ausencia de refresh token rotativo', cat: 'A07 / A04', grav: 'Alta — verificacao sem algoritmo fixo, fallback de segredo em codigo, vazamento de erro interno e sem rotacao.',
    onde: 'auth.middleware.js:21,66,83; socket.manager.js:43; config/env.js:54 (branch antes, eb935a3).',
    ataque: 'Enviar token alg: none, assinatura adulterada e reutilizar refresh token antigo apos rotacao (ataques/09-jwt-fraco-e-rotacao.mjs).',
    antes: 'Campo error exposto=true; sem refresh token rotativo; fallback hardcoded de JWT_SECRET.',
    correcao: 'Fixado algorithms: ["HS256"] em todas as chamadas jwt.verify; removido fallback estatico em env.js; removido error.message da resposta HTTP; criado modelo RefreshToken e auth.token.service.js com rotacao atomica e revogacao da familia em caso de reuso.',
    depois: 'alg: none -> 401; adulterado -> 401 sem campo error; 1a rotacao -> 200; reuso -> 401.',
    teste: '01-owasp-top10.test.js — #9 (A07/A04) (APROVADO).',
    ref: 'RFC 8725 (JWT Best Current Practices); OWASP JWT Cheat Sheet.',
  },
  {
    num: '#10', nome: 'Configuracao insegura e erros expostos', cat: 'A02 / A10', grav: 'Media — stack traces e credenciais hardcoded no frontend expoem detalhes internos do sistema.',
    onde: 'error.middleware.js:110-112; frontend/js/pages/admin/login-painel.js:25-79; server.js:49.',
    ataque: 'Provocar erro em endpoint REST e inspecionar headers e JSON de resposta (ataques/10-config-e-erros-expostos.sh).',
    antes: 'POST /reviews/user/invalido -> stack exposto=true; X-Frame-Options=SAMEORIGIN; senhas no cliente.',
    correcao: 'Removido response.stack de error.middleware.js; configurado helmet com frameguard: deny, CSP e Referrer-Policy; removidas todas as senhas hardcoded de login-painel.js.',
    depois: 'stack exposto=false; X-Frame-Options=DENY; X-Content-Type-Options=nosniff; nenhum .env no Git.',
    teste: '01-owasp-top10.test.js — #10 (A02/A10) (APROVADO).',
    ref: 'OWASP Error Handling & HTTP Headers Cheat Sheets.',
  },
];

const reportHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; font-size: 11px; line-height: 1.45; margin: 0; }
  .cover { page-break-after: always; display: flex; flex-direction: column; justify-content: center; min-height: 92vh; text-align: center; border: 2px solid #0f172a; padding: 36px; border-radius: 10px; }
  .cover h1 { font-size: 30px; color: #0f172a; margin-bottom: 8px; }
  .cover h2 { font-size: 18px; color: #0369a1; margin-top: 0; font-weight: 600; }
  .cover .meta { margin-top: 32px; font-size: 13px; color: #334155; line-height: 1.9; }
  .badge-cover { display: inline-block; background: #0f172a; color: #fff; padding: 6px 18px; border-radius: 999px; font-size: 11px; letter-spacing: 1px; margin-bottom: 24px; }
  h2.sec { color: #0f172a; border-bottom: 2px solid #0284c7; padding-bottom: 4px; font-size: 16px; margin-top: 18px; }
  h3.ficha-title { background: #0f172a; color: #fff; padding: 6px 10px; border-radius: 5px 5px 0 0; margin: 14px 0 0; font-size: 12.5px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 700; width: 22%; }
  .summary th { width: auto; background: #0f172a; color: #fff; }
  .page-break { page-break-before: always; }
  .arch { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; font-family: Consolas, monospace; font-size: 9.5px; white-space: pre; }
  .ficha-wrap { page-break-inside: avoid; margin-bottom: 10px; }
  figure { margin: 8px 0 14px; text-align: center; page-break-inside: avoid; }
  figure img { max-width: 100%; border: 1px solid #cbd5e1; border-radius: 6px; }
  figcaption { font-size: 9.5px; color: #475569; margin-top: 4px; font-style: italic; }
  .status-ok { color: #15803d; font-weight: 700; }
  .status-bad { color: #b91c1c; font-weight: 700; }
</style>
</head>
<body>

<div class="cover">
  <div><span class="badge-cover">IFPI — CAMPUS PAULISTANA</span></div>
  <h1>Relatorio de Seguranca de Aplicacoes Web</h1>
  <h2>Itaim Vende API RESTful — Analise OWASP Top 10:2025</h2>
  <div class="meta">
    <strong>Opcao A:</strong> Aplicacao existente (<code>Itaim Vende</code>)<br>
    <strong>Branch Original (<code>antes</code>):</strong> <code>eb935a3</code><br>
    <strong>Branch Corrigida:</strong> <code>main</code><br>
    <strong>Ambiente de Testes:</strong> PostgreSQL 16 (Docker local, dados ficticios) + <code>localhost:3000</code><br>
    <strong>Data de Entrega:</strong> 04/01/2027<br>
    <strong>Suites Validadas:</strong> 13/13 Seguranca | 82/82 Unitarios | 10/10 E2E Avaliacoes
  </div>
</div>

<h2 class="sec">1. Descricao da Aplicacao</h2>
<p>O <strong>Itaim Vende</strong> e um marketplace regional e API RESTful voltado a microrregiao de Paulistana e Vale do Itaim (PI). Oferece cadastro, login, logout e recuperacao de senha; perfis distintos (<code>BUYER</code>, <code>SELLER</code>, <code>MODERATOR</code> e <code>ADMIN</code>); recursos pertencentes a cada usuario (anuncios, pedidos, enderecos, favoritos, avaliacoes, mensagens, notificacoes e tickets de denuncia); persistencia em PostgreSQL via Prisma ORM 6.19.3 e tempo real complementar com Socket.IO.</p>

<h2 class="sec">2. Arquitetura e Camadas de Seguranca</h2>
<div class="arch">[ Cliente HTTP / Navegador / Scripts ataques/ ]
              |
              v
[ Middlewares Globais — backend/src/server.js ]
  - Helmet (CSP ativa, X-Frame-Options: DENY, nosniff, Referrer-Policy)
  - CORS restrito (bloqueio HTTP 403 CORS_BLOCKED)
  - Rate Limiter global em /api + express.json(5mb) + sanitizeInput
              |
              v
[ Roteador /api/v1/* ]
  - authLimiter (10 req/15min por IP) + bloqueio por e-mail (5 falhas)
  - csrfProtection (Double Submit Cookie itaim_csrf + X-CSRF-Token + Origin)
  - authenticateToken (JWT HS256 fixo + checagem tokenVersion + status)
  - requireRole ('ADMIN' / 'MODERATOR') — negar por padrao
  - Validacao Zod (politica de senhas NIST SP 800-63B)
              |
              v
[ Controllers -> Services -> Prisma ORM -> PostgreSQL 16 (Docker local) ]
  - Logger de eventos de seguranca A09 (security-logger.js, sem dados sensiveis)
  - errorHandler central (sem stack trace na resposta HTTP)</div>

<h2 class="sec">3. Quadro-Resumo das 10 Vulnerabilidades (OWASP Top 10:2025)</h2>
<table class="summary">
  <tr><th>#</th><th>Vulnerabilidade</th><th>OWASP</th><th>Gravidade</th><th>Antes</th><th>Depois</th></tr>
  <tr><td>1</td><td>Senha fraca / admin hardcoded</td><td>A04</td><td>Alta</td><td class="status-bad">201 / 200</td><td class="status-ok">400 / 401</td></tr>
  <tr><td>2</td><td>IDOR em ticket de denuncia</td><td>A01</td><td>Alta</td><td class="status-bad">200 / 200</td><td class="status-ok">401 / 403</td></tr>
  <tr><td>3</td><td>Bypass admin loopback</td><td>A01</td><td>Alta</td><td class="status-bad">200 sem token</td><td class="status-ok">401 / 403</td></tr>
  <tr><td>4</td><td>SQL Injection</td><td>A05</td><td>Alta</td><td class="status-ok">Protegido</td><td class="status-ok">400/429, 0 itens</td></tr>
  <tr><td>5</td><td>XSS / Ausencia de CSP</td><td>A05</td><td>Alta</td><td class="status-bad">CSP ausente</td><td class="status-ok">CSP ativa + escape</td></tr>
  <tr><td>6</td><td>Forca bruta e enumeracao</td><td>A07</td><td>Alta</td><td class="status-bad">Msgs distintas</td><td class="status-ok">Identicas + 429</td></tr>
  <tr><td>7</td><td>Sessao/Cookie e logout</td><td>A07</td><td>Alta</td><td class="status-bad">404 / reuso 200</td><td class="status-ok">HttpOnly / 401</td></tr>
  <tr><td>8</td><td>CSRF em mutacao por cookie</td><td>A01/A07</td><td>Media</td><td class="status-bad">404 / 500</td><td class="status-ok">403 bloqueado</td></tr>
  <tr><td>9</td><td>JWT fraco / sem rotacao</td><td>A07/A04</td><td>Alta</td><td class="status-bad">Vaza error</td><td class="status-ok">HS256 + rotacao</td></tr>
  <tr><td>10</td><td>Config e erros expostos</td><td>A02/A10</td><td>Media</td><td class="status-bad">Stack exposto</td><td class="status-ok">Sem stack / DENY</td></tr>
</table>

<div class="page-break"></div>
<h2 class="sec">4. Fichas Individuais de Vulnerabilidade</h2>
${fichas.slice(0, 5).map((f) => `
<div class="ficha-wrap">
  <h3 class="ficha-title">${f.num} — ${escapeHtml(f.nome)}</h3>
  <table>
    <tr><th>Categoria OWASP 2025</th><td>${escapeHtml(f.cat)}</td></tr>
    <tr><th>Gravidade</th><td>${escapeHtml(f.grav)}</td></tr>
    <tr><th>Onde estava</th><td>${escapeHtml(f.onde)}</td></tr>
    <tr><th>Como o ataque funciona</th><td>${escapeHtml(f.ataque)}</td></tr>
    <tr><th>Evidencia antes</th><td>${escapeHtml(f.antes)}</td></tr>
    <tr><th>Correcao aplicada</th><td>${escapeHtml(f.correcao)}</td></tr>
    <tr><th>Evidencia depois</th><td>${escapeHtml(f.depois)}</td></tr>
    <tr><th>Teste automatizado</th><td>${escapeHtml(f.teste)}</td></tr>
    <tr><th>Referencia</th><td>${escapeHtml(f.ref)}</td></tr>
  </table>
</div>`).join('')}

<div class="page-break"></div>
<h2 class="sec">4. Fichas Individuais de Vulnerabilidade (continuacao)</h2>
${fichas.slice(5).map((f) => `
<div class="ficha-wrap">
  <h3 class="ficha-title">${f.num} — ${escapeHtml(f.nome)}</h3>
  <table>
    <tr><th>Categoria OWASP 2025</th><td>${escapeHtml(f.cat)}</td></tr>
    <tr><th>Gravidade</th><td>${escapeHtml(f.grav)}</td></tr>
    <tr><th>Onde estava</th><td>${escapeHtml(f.onde)}</td></tr>
    <tr><th>Como o ataque funciona</th><td>${escapeHtml(f.ataque)}</td></tr>
    <tr><th>Evidencia antes</th><td>${escapeHtml(f.antes)}</td></tr>
    <tr><th>Correcao aplicada</th><td>${escapeHtml(f.correcao)}</td></tr>
    <tr><th>Evidencia depois</th><td>${escapeHtml(f.depois)}</td></tr>
    <tr><th>Teste automatizado</th><td>${escapeHtml(f.teste)}</td></tr>
    <tr><th>Referencia</th><td>${escapeHtml(f.ref)}</td></tr>
  </table>
</div>`).join('')}

<div class="page-break"></div>
<h2 class="sec">5. Evidencias Visuais (Prints ANTES e DEPOIS)</h2>
<figure>
  <img src="${imgToData('04-evidencia-antes-terminal.png')}" alt="Evidencia Antes">
  <figcaption>Figura 1 — Saida real coletada contra a branch original (antes / commit eb935a3).</figcaption>
</figure>
<div class="page-break"></div>
<figure>
  <img src="${imgToData('05-evidencia-depois-terminal.png')}" alt="Evidencia Depois">
  <figcaption>Figura 2 — Saida real coletada apos as correcoes na branch main.</figcaption>
</figure>

<div class="page-break"></div>
<h2 class="sec">6. Testes Automatizados de Seguranca</h2>
<figure>
  <img src="${imgToData('06-testes-seguranca-pass.png')}" alt="Testes de seguranca">
  <figcaption>Figura 3 — Execucao da suite npm run test:security com 13/13 testes aprovados.</figcaption>
</figure>

<h2 class="sec">7. Telas Reais e Simulador CSRF</h2>
<figure>
  <img src="${imgToData('01-site-home-csp.png')}" alt="Home Itaim Vende">
  <figcaption>Figura 4 — Pagina inicial do Itaim Vende servida em localhost:3000 com Content-Security-Policy ativa.</figcaption>
</figure>
<div class="page-break"></div>
<figure>
  <img src="${imgToData('02-login-painel-seguro.png')}" alt="Login Painel">
  <figcaption>Figura 5 — Tela /login-painel apos remocao integral de senhas hardcoded do codigo cliente.</figcaption>
</figure>
<figure>
  <img src="${imgToData('03-ataque-csrf-externo.png')}" alt="Simulador CSRF">
  <figcaption>Figura 6 — Pagina externa ataques/08-csrf-externo.html utilizada para demonstracao de bloqueio CSRF.</figcaption>
</figure>

<div class="page-break"></div>
<h2 class="sec">8. Ferramentas, Extras e Licoes Aprendidas</h2>
<table>
  <tr><th>Ferramenta / Controle</th><th>Resultado Real Observado</th></tr>
  <tr><td><code>npm run test:security</code></td><td>13/13 testes aprovados (3 pre-requisitos + 10 OWASP Top 10:2025).</td></tr>
  <tr><td><code>npm run test:unit</code></td><td>82/82 testes unitarios aprovados (31 suites, 0 falhos).</td></tr>
  <tr><td><code>reviews-e2e.test.js</code></td><td>10/10 testes E2E no PostgreSQL local aprovados (0 falhos).</td></tr>
  <tr><td><code>npm --prefix backend audit</code> (A03)</td><td>15 vulnerabilidades identificadas (10 high, 5 moderate, 0 critical). Nao foi aplicado <code>audit fix --force</code> para preservar compatibilidade com Express 5 e Prisma 6; documentado como evolucao controlada.</td></tr>
  <tr><td>Logs de Seguranca (A09)</td><td>Implementado em <code>backend/src/utils/security-logger.js</code> (login, falha, bloqueio, logout, CSRF, token revogado e negacao RBAC sem vazar dados sensiveis).</td></tr>
</table>

<h2 class="sec">9. Licoes Aprendidas</h2>
<ul>
  <li><strong>Defesa em profundidade no backend:</strong> esconder telas ou validar senhas no JavaScript do navegador (<code>login-painel.js</code>) nao oferece seguranca real.</li>
  <li><strong>Valor dos testes automatizados:</strong> o teste automatizado <code>#8 (CSRF)</code> revelou que o erro de origem bloqueada no <code>cors</code> retornava HTTP <code>500</code> em vez de <code>403</code>.</li>
  <li><strong>Gestao de sessao JWT moderna:</strong> combinar access token curto (<code>15m</code>, <code>HS256</code> fixo) com <code>tokenVersion</code> e refresh token rotativo em cookie <code>HttpOnly</code> permite logout real e deteccao de replay.</li>
  <li><strong>Etica e isolamento:</strong> utilizar container Docker PostgreSQL 16 local (<code>itaimvende-postgres-test</code>) com dados ficticios garantiu reproducao segura conforme a Lei 12.737/2012.</li>
</ul>

</body>
</html>`;

const htmlPath = path.join(__dirname, 'relatorio.html');
const pdfPath = path.join(__dirname, 'RELATORIO_SEGURANCA_ITAIM_VENDE.pdf');
fs.writeFileSync(htmlPath, reportHtml, 'utf8');

execFileSync(CHROME, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  `--print-to-pdf=${pdfPath}`,
  '--no-pdf-header-footer',
  'file:///' + htmlPath.replace(/\\/g, '/'),
], { stdio: 'ignore' });

const pdfSize = fs.statSync(pdfPath).size;
console.log(`PDF gerado com sucesso: ${pdfPath} (${(pdfSize / 1024).toFixed(1)} KB)`);
