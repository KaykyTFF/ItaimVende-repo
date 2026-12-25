# Relatorio de Seguranca da Aplicacao Web — Itaim Vende API

**Instituicao:** Instituto Federal de Educacao, Ciencia e Tecnologia do Piaui (IFPI) — Campus Paulistana  
**Data da Entrega:** 04/01/2027  
**Opcao Escolhida:** Opcao A — Aplicacao existente (`Itaim Vende`)  
**Branch Original (`antes`):** `eb935a3`  
**Branch Corrigida (`main`):** estado atual apos aplicacao das correcoes OWASP Top 10:2025  
**Ambiente de Testes:** `http://localhost:3000` + container local `itaimvende-postgres-test` (`postgres:16-alpine`, dados ficticios)

---

## 1. Descricao da Aplicacao

O **Itaim Vende** e uma plataforma web e API RESTful voltada ao comercio regional da microrregiao de Paulistana e Vale do Itaim (PI). A aplicacao oferece:
- Cadastro, login, logout e recuperacao de senha;
- Perfis diferenciados (`BUYER`, `SELLER`, `MODERATOR` e `ADMIN`);
- Recursos pertencentes a cada usuario (anuncios, pedidos, enderecos, favoritos, avaliacoes, mensagens, notificacoes e tickets de denuncia);
- Persistencia em PostgreSQL via Prisma ORM `6.19.3` e comunicacao em tempo real complementar via Socket.IO.

## 2. Arquitetura e Fluxo de Seguranca

```text
[ Cliente / Navegador / Scripts ataques/ ]
              |
              v
[ Middlewares Globais (server.js) ]
  - Helmet (CSP ativa, X-Frame-Options: DENY, nosniff, Referrer-Policy)
  - CORS restrito (bloqueio HTTP 403 CORS_BLOCKED)
  - Rate Limiter global em /api + express.json(5mb) + sanitizeInput
              |
              v
[ Rotas /api/v1/* ]
  - Rate Limiters especificos (authLimiter: 10 req/15min por IP)
  - csrfProtection (Double Submit Cookie itaim_csrf + X-CSRF-Token + Origin)
  - authenticateToken (JWT HS256 fixo + verificacao tokenVersion + status)
  - requireRole ('ADMIN' / 'MODERATOR') — negar por padrao
  - Validacao Zod (politica NIST de senhas, schemas de entrada)
              |
              v
[ Controllers -> Services -> Prisma ORM -> PostgreSQL 16 (Docker local) ]
  - Logger de eventos de seguranca A09 (security-logger.js, sem dados sensiveis)
  - Error Handler central (sem stack trace na resposta HTTP)
```

---

## 3. Quadro-Resumo das 10 Vulnerabilidades (OWASP Top 10:2025)

| # | Vulnerabilidade | OWASP 2025 | Gravidade | Status Antes | Status Depois |
| :-: | :--- | :--- | :---: | :--- | :--- |
| 1 | Senha fraca e credenciais hardcoded | A04 | Alta | Vulneravel (`201` p/ 7 chars; `200` admin hardcoded) | Corrigido (`400` / `401`) |
| 2 | IDOR em ticket de denuncia | A01 | Alta | Vulneravel (`200` anonimo e User B) | Corrigido (`401` / `403`) |
| 3 | Rota admin com bypass loopback | A01 | Alta | Vulneravel (`200` sem token) | Corrigido (`401` / `403`) |
| 4 | SQL Injection | A05 | Alta | Protegido (Prisma ORM parametrizado) | Comprovado (`400`/`429`, 0 itens) |
| 5 | XSS Armazenado / Ausencia de CSP | A05 | Alta | Parcial (CSP ausente; `innerHTML` sem escape) | Corrigido (CSP ativa + escape) |
| 6 | Forca bruta e enumeracao de usuarios | A07 | Alta | Vulneravel (mensagens distintas; limite alto) | Corrigido (mensagens identicas + 429) |
| 7 | Sessao / Cookie inseguro e logout | A07 | Alta | Vulneravel (sem cookie, `/logout` 404, reuso 200) | Corrigido (`HttpOnly`, revogacao `401`) |
| 8 | CSRF em mutacao baseada em cookie | A01 / A07 | Media | Ausencia de `/csrf-token` e validacao CSRF | Corrigido (`403` sem token/origem) |
| 9 | JWT fraco / ausencia de refresh rotativo | A07, A04 | Alta | Parcial (`alg` nao fixado, vaza `error`, sem refresh) | Corrigido (`HS256` fixo + rotacao) |
| 10 | Configuracao e erros expostos | A02, A10 | Media | Vulneravel (`stack` exposto, senhas no cliente) | Corrigido (sem `stack`, `DENY`, limpo) |

---

## 4. Fichas Individuais de Vulnerabilidade (Modelo do Roteiro)

### Ficha #1 — Senha fraca e credenciais hardcoded de administrador
- **Categoria OWASP 2025:** A04 Cryptographic Failures
- **Gravidade:** Alta — permite cadastro de senhas fracas e autenticacao administrativa sem validacao real do hash bcrypt.
- **Onde estava:** `backend/src/schemas/auth/auth.schema.js:7-10`, `backend/src/services/auth/auth.identity.service.js:259-260`, `backend/src/services/auth/auth.profile.service.js:357-358` (branch `antes`, commit `eb935a3`).
- **Como o ataque funciona:** Enviar `POST /api/v1/auth/register` com senha de 7 caracteres (`123456a`) ou `POST /api/v1/auth/login` com `admin@gmail.com` e senha hardcoded (`ataques/01-senha-politica-nist.sh`).
- **Evidencia antes:** `POST /auth/register (123456a)` -> `HTTP 201`; `POST /auth/login (admin hardcoded)` -> `HTTP 200`.
- **Correcao aplicada:** Criado `backend/src/utils/password-policy.js` (minimo 8 caracteres, maximo 128 e blocklist de senhas comuns — padrao NIST SP 800-63B), aplicado em `auth.schema.js`; removidas todas as comparacoes de senha em texto claro em `auth.identity.service.js` e `auth.profile.service.js`.
- **Evidencia depois:** `POST /auth/register (123456a)` -> `HTTP 400`; `POST /auth/login (admin hardcoded)` -> `HTTP 401`.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#1 (A04)` (APROVADO).
- **Referencia:** OWASP Authentication & Password Storage Cheat Sheets; NIST SP 800-63B.

### Ficha #2 — IDOR em ticket de denuncia
- **Categoria OWASP 2025:** A01 Broken Access Control
- **Gravidade:** Alta — qualquer usuario autenticado ou anonimo lia descricao e detalhes de denuncias de terceiros.
- **Onde estava:** `backend/src/routes/report/report.routes.js:24`, `backend/src/services/report/report.query.service.js:15-110` (`antes`, `eb935a3`).
- **Como o ataque funciona:** Consultar `GET /api/v1/reports/ticket/TK-XXXXXX` sem token ou com JWT de outro usuario (`ataques/02-idor-ticket.sh`).
- **Evidencia antes:** Anonimo -> `HTTP 200`; Usuario B -> `HTTP 200`.
- **Correcao aplicada:** Adicionado campo `reporterId` no modelo `Report` (`schema.prisma`), rota alterada para exigir `authenticateToken` e service atualizado para validar `requester.id === report.reporterId` ou papel `ADMIN`/`MODERATOR`.
- **Evidencia depois:** Anonimo -> `HTTP 401`; Usuario B -> `HTTP 403`; Autor e `ADMIN` -> `HTTP 200`.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#2 (A01)` (APROVADO).
- **Referencia:** OWASP IDOR Cheat Sheet.

### Ficha #3 — Rota administrativa com bypass de loopback
- **Categoria OWASP 2025:** A01 Broken Access Control
- **Gravidade:** Alta — qualquer processo ou usuario em `localhost` obtinha privilegios `ADMIN` sem credenciais.
- **Onde estava:** `backend/src/routes/system/system.routes.js:25-52` (`antes`, `eb935a3`).
- **Como o ataque funciona:** Enviar `GET /api/v1/system/status` direto para `http://localhost:3000` sem header `Authorization` (`ataques/03-rota-admin-bypass.sh`).
- **Evidencia antes:** Sem token em localhost -> `HTTP 200`.
- **Correcao aplicada:** Removido o bypass `127.0.0.1`/`::1` por completo; aplicado `router.use(authenticateToken, requireRole('ADMIN'))` em todas as rotas `/system/*` (negar por padrao).
- **Evidencia depois:** Sem token -> `HTTP 401`; token `BUYER` -> `HTTP 403`; token `ADMIN` -> `HTTP 200`.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#3 (A01)` (APROVADO).
- **Referencia:** OWASP Authorization Cheat Sheet.

### Ficha #4 — SQL Injection (protecao ja existente comprovada)
- **Categoria OWASP 2025:** A05 Injection
- **Gravidade:** Alta — se existisse concatenacao SQL, comprometeria todo o banco PostgreSQL.
- **Onde estava:** Verificados `backend/src/services/product/product.query.service.js:129-138` e consultas Prisma (`antes`, `eb935a3`).
- **Como o ataque funciona:** Envio de `' OR '1'='1` em `POST /auth/login` e `GET /products?search=...` (`ataques/04-sql-injection.sh`).
- **Evidencia antes:** Login -> `HTTP 400`; busca -> `HTTP 200` com `0` resultados.
- **Correcao aplicada:** Protecao nativa ja estava correta por meio do Prisma ORM parametrizado e tagged template literals em `$queryRaw`. Mantida e comprovada por teste automatizado.
- **Evidencia depois:** Login -> `HTTP 400`/`429`; busca -> `HTTP 200` com `0` resultados.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#4 (A05)` (APROVADO).
- **Referencia:** OWASP SQL Injection Prevention Cheat Sheet.

### Ficha #5 — Cross-Site Scripting armazenado e ausencia de CSP
- **Categoria OWASP 2025:** A05 Injection
- **Gravidade:** Alta — sem Content-Security-Policy e com `innerHTML` sem escape, payloads maliciosos poderiam executar scripts no navegador de moderadores e usuarios.
- **Onde estava:** `backend/src/server.js:49` (`contentSecurityPolicy: false`) e `frontend/js/pages/admin/painel-moderacao.js:105-150`.
- **Como o ataque funciona:** Verificar header `Content-Security-Policy` e enviar `<script>alert(1)</script>` em titulo de anuncio (`ataques/05-xss-armazenado.sh`).
- **Evidencia antes:** Header `Content-Security-Policy` -> `AUSENTE`.
- **Correcao aplicada:** Ativada CSP no `helmet` em `server.js` (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`), criado utilitario `frontend/js/core/utils/escape-html.js` e escapados campos dinamicos em `painel-moderacao.js`, mantendo `sanitizeInput` no backend.
- **Evidencia depois:** Header `Content-Security-Policy` -> `PRESENTE`; tag `<script>` removida antes da persistencia.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#5 (A05)` (APROVADO).
- **Referencia:** OWASP XSS Prevention & Content Security Policy Cheat Sheets.

### Ficha #6 — Forca bruta no login e enumeracao de usuarios
- **Categoria OWASP 2025:** A07 Authentication Failures
- **Gravidade:** Alta — permite descobrir e-mails cadastrados e automatizar tentativas de senha.
- **Onde estava:** `backend/src/services/auth/auth.password-reset.service.js:26-67`, `backend/src/services/auth/auth.identity.service.js:251-263`, `backend/src/routes/auth/auth.routes.js:36-45`, `backend/src/routes/account/account.routes.js:39`.
- **Como o ataque funciona:** Comparar mensagens de `forgot-password` e disparar sequencia de logins incorretos (`ataques/06-brute-force-enumeracao.mjs`).
- **Evidencia antes:** Mensagem diferente para e-mail existente (`"Código de recuperação enviado para o seu e-mail!"`) vs inexistente (`"Se o e-mail informado estiver cadastrado, as instruções foram enviadas."`).
- **Correcao aplicada:** Mensagens uniformizadas em `forgot-password`; validacao de senha via `bcrypt` movida antes da checagem de status `BANNED`/`SUSPENDED`; `authLimiter` reduzido para 10 req/15min por IP; bloqueio temporario por e-mail apos 5 falhas consecutivas; removido skip `x-test-runner` em `account.routes.js`; logs estruturados A09 em `security-logger.js`.
- **Evidencia depois:** Mensagens identicas em `forgot-password`; rajada de tentativas bloqueada com `HTTP 429`.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#6 (A07)` (APROVADO).
- **Referencia:** OWASP Credential Stuffing & Authentication Cheat Sheets.

### Ficha #7 — Sessao/Cookie inseguro e ausencia de logout no servidor
- **Categoria OWASP 2025:** A07 Authentication Failures
- **Gravidade:** Alta — tokens permaneciam validos mesmo apos o usuario clicar em sair.
- **Onde estava:** `backend/src/controllers/auth/auth.identity.controller.js`, `backend/src/routes/auth/auth.routes.js`, `backend/src/middlewares/auth.middleware.js`.
- **Como o ataque funciona:** Realizar login, inspecionar `Set-Cookie`, chamar `/auth/logout` e reusar o access token (`ataques/07-sessao-cookie-logout.sh`).
- **Evidencia antes:** `Set-Cookie` -> `AUSENTE`; `POST /auth/logout` -> `HTTP 404`; `GET /auth/me` apos logout -> `HTTP 200`.
- **Correcao aplicada:** Implementado cookie `itaim_refresh` (`HttpOnly; SameSite=Lax; Path=/api/v1/auth; Secure` em producao), campo `tokenVersion` em `User`, endpoint `POST /api/v1/auth/logout` que revoga familia de refresh tokens, incrementa `tokenVersion` e limpa cookies.
- **Evidencia depois:** Cookies emitidos com atributos seguros; `POST /auth/logout` -> `HTTP 200`; reuso do token -> `HTTP 401`.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#7 (A07)` (APROVADO).
- **Referencia:** OWASP Session Management Cheat Sheet.

### Ficha #8 — CSRF em requisicao que altera sessao/dados
- **Categoria OWASP 2025:** A01 / A07 (Session & Request Forgery)
- **Gravidade:** Media — com cookies de sessao ativos, paginas externas poderiam disparar requisicoes cross-site sem validacao de origem/token.
- **Onde estava:** Ausencia de middleware CSRF e endpoint `/api/v1/auth/csrf-token` (`antes`, `eb935a3`).
- **Como o ataque funciona:** Pagina externa (`ataques/08-csrf-externo.html`) envia `POST /api/v1/auth/refresh` sem `X-CSRF-Token` e com `Origin` externo.
- **Evidencia antes:** `GET /auth/csrf-token` -> `HTTP 404`; `POST /auth/refresh` -> `HTTP 500`.
- **Correcao aplicada:** Criado `backend/src/middlewares/csrf.middleware.js` (Double Submit Cookie `itaim_csrf` + header `X-CSRF-Token` comparado via `crypto.timingSafeEqual` + verificacao de `Origin`), endpoint `GET /api/v1/auth/csrf-token`, `SameSite=Lax` e erro CORS padronizado com `HTTP 403 CORS_BLOCKED`.
- **Evidencia depois:** `GET /auth/csrf-token` -> `HTTP 200`; `POST /auth/refresh` de origem externa sem token -> `HTTP 403`.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#8 (CSRF)` (APROVADO).
- **Referencia:** OWASP Cross-Site Request Forgery Prevention Cheat Sheet.

### Ficha #9 — JWT fraco e ausencia de refresh token com rotacao
- **Categoria OWASP 2025:** A07 Authentication Failures / A04 Cryptographic Failures
- **Gravidade:** Alta — ausencia de algoritmo fixo na verificacao, fallback de segredo em codigo, vazamento de `error.message` e falta de rotacao de tokens.
- **Onde estava:** `backend/src/middlewares/auth.middleware.js:21,66,83`, `backend/src/sockets/socket.manager.js:43`, `backend/src/config/env.js:54`.
- **Como o ataque funciona:** Envio de token `alg: none`, token adulterado e tentativa de reuso de refresh token antigo (`ataques/09-jwt-fraco-e-rotacao.mjs`).
- **Evidencia antes:** Campo `error` interno vazado (`true`), `JWT_SECRET` com fallback estatico e sem refresh token rotativo.
- **Correcao aplicada:** Fixado `{ algorithms: ['HS256'] }` em todas as chamadas `jwt.verify`, removido fallback hardcoded em `env.js`, removido `error.message` da resposta HTTP, criado modelo `RefreshToken` no Prisma e `auth.token.service.js` com rotacao atomica e deteccao de reuso (revogando toda a `familyId`).
- **Evidencia depois:** `alg: none` -> `401`; adulterado -> `401` sem campo `error`; 1a rotacao -> `200`; reuso do token antigo -> `401`.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#9 (A07/A04)` (APROVADO).
- **Referencia:** RFC 8725 (JWT Best Current Practices); OWASP JWT Cheat Sheet.

### Ficha #10 — Configuracao e erros expostos
- **Categoria OWASP 2025:** A02 Security Misconfiguration / A10 Mishandling of Exceptional Conditions
- **Gravidade:** Media — stack traces e credenciais de desenvolvimento expostos facilitam reconhecimento e ataque.
- **Onde estava:** `backend/src/middlewares/error.middleware.js:110-112`, `frontend/js/pages/admin/login-painel.js:25-79`, `backend/src/server.js:49`.
- **Como o ataque funciona:** Provocar erro em endpoint REST e inspecionar cabecalhos/corpo da resposta e arquivos do frontend (`ataques/10-config-e-erros-expostos.sh`).
- **Evidencia antes:** `POST /reviews/user/invalido` -> `stack exposto=true`; `X-Frame-Options=SAMEORIGIN`; senhas de dev presentes em `login-painel.js`.
- **Correcao aplicada:** Removido `response.stack` de `error.middleware.js`, endurecido `helmet` (`frameguard: deny`, `CSP`, `Referrer-Policy`), removidas senhas hardcoded de `login-painel.js` e corrigido consumo da resposta de `/api/v1/auth/login`.
- **Evidencia depois:** `stack exposto=false`; `X-Frame-Options=DENY`; `X-Content-Type-Options=nosniff`; nenhum `.env` rastreado no Git.
- **Teste automatizado:** `01-owasp-top10.test.js` — `#10 (A02/A10)` (APROVADO).
- **Referencia:** OWASP Error Handling & HTTP Headers Cheat Sheets.

---

## 5. Resultados das Suites e Ferramentas

- `npm run test:security`: **13/13 aprovados** (3 pre-requisitos + 10 OWASP Top 10:2025, 0 falhos).
- `npm run test:unit`: **82/82 aprovados** (31 suites, 0 falhos).
- `node --test backend/tests/reviews-e2e.test.js`: **10/10 aprovados** (0 falhos).
- **Logs de seguranca (A09):** implementado em `backend/src/utils/security-logger.js` registrando eventos de login, falha, bloqueio, logout, CSRF, token revogado e negacao RBAC sem vazar senhas ou tokens.
- **Auditoria de dependencias (A03 — `npm --prefix backend audit`):** identificadas **15 vulnerabilidades** (10 high, 5 moderate, 0 critical) no grafo atual; nao foi aplicado `npm audit fix --force` automaticamente para preservar compatibilidade com Express 5 e Prisma 6.

## 6. Licoes Aprendidas

1. **Seguranca no cliente e apenas UX:** esconder botoes ou guardar senhas em `login-painel.js` nunca substitui autenticacao e RBAC no backend.
2. **Testes automatizados encontram bugs reais:** nosso proprio teste `#8 (CSRF)` revelou que o middleware `cors` retornava HTTP `500` em vez de `403` para origens externas.
3. **Rotacao de Refresh Token + `tokenVersion` fecham a lacuna do JWT stateless:** permitem expiracao curta (`15m`), logout real no servidor e bloqueio de replay.
4. **Ambiente isolado evita danos:** usar `docker-compose.test.yml` com PostgreSQL 16 local e dados ficticios permitiu simular ataques de forma etica e reprodutivel.
