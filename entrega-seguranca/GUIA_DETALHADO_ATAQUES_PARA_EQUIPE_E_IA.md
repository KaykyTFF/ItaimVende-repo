# Guia Detalhado dos 10 Ataques (Para a Equipe e para a IA de Cada Integrante)

Este documento explica **cada um dos 10 ataques obrigatorios (OWASP Top 10:2025)** do projeto **Itaim Vende**, com:
1. O que a vulnerabilidade e e por que importa.
2. Onde estava no codigo original (branch `antes`, commit `eb935a3`).
3. Como executar o ataque no terminal (PowerShell / Git Bash / Navegador).
4. O que acontecia **ANTES** vs o que acontece **DEPOIS** (branch `main`).
5. O que falar no video ou na apresentacao ao vivo.
6. Um **bloco de contexto pronto para copiar e colar na IA** de qualquer integrante.

---

## Bloco de Contexto Pronto para Colar na IA do Integrante

Copie e cole o texto abaixo na sua IA antes de pedir roteiro, slides ou explicacoes da sua parte:

```text
Estou apresentando/gravando um trabalho academico da disciplina Seguranca de Aplicacoes Web (IFPI Campus Paulistana) sobre o projeto Itaim Vende (API RESTful em Node.js + Express 5 + Prisma ORM + PostgreSQL 16 em Docker local).
Temos duas branches:
- Branch "antes" (commit eb935a3): codigo original antes das correcoes.
- Branch "main": codigo corrigido contra as 10 vulnerabilidades obrigatorias (OWASP Top 10:2025).

Ambiente: http://localhost:3000 (dados ficticios em Docker local itaimvende-postgres-test).
Suite de testes automatizados: "npm run test:security" (13/13 aprovados na main) e "npm run test:unit" (82/82 aprovados).
Scripts de ataque: pasta ataques/ (01 a 10, incluindo 08-csrf-externo.html).

Me ajude a explicar de forma clara, simples e tecnicamente correta o ataque #<NUMERO> (<NOME>), destacando:
1. O risco real (OWASP 2025).
2. Como o ataque funciona passo a passo.
3. O resultado real ANTES (vulneravel) vs DEPOIS (bloqueado).
4. Qual arquivo/linha foi corrigido e por que a defesa resolve o problema.
Nao invente endpoints, numeros ou vulnerabilidades alem dos dados reais que eu passar.
```

---

## Detalhamento dos 10 Ataques

### Ataque #1 — Senha fraca e credenciais hardcoded de administrador (`OWASP A04`)
- **Risco:** Permitia cadastrar senhas triviais (ex.: 7 chars ou `password123`) e autenticar como `admin@gmail.com` usando senha escrita em texto claro no codigo.
- **Onde estava (`antes`):** `backend/src/schemas/auth/auth.schema.js`, `backend/src/services/auth/auth.identity.service.js:259-260`, `backend/src/services/auth/auth.profile.service.js:357-358`.
- **Script:** `ataques/01-senha-politica-nist.sh`
- **Como rodar no PowerShell:**
  ```powershell
  curl.exe -i -X POST "http://localhost:3000/api/v1/auth/register" -H "Content-Type: application/json" -d '{\"name\":\"Teste Fraco\",\"email\":\"fraca_nist@itaimvende.local\",\"password\":\"123456a\"}'
  curl.exe -i -X POST "http://localhost:3000/api/v1/auth/login" -H "Content-Type: application/json" -d '{\"email\":\"admin@gmail.com\",\"password\":\"admin\"}'
  ```
- **Antes:** `HTTP 201` (aceitou senha de 7 chars) e `HTTP 200` (aceitou senha hardcoded de admin).
- **Depois (`main`):** `HTTP 400` (rejeitada pela politica NIST SP 800-63B em `password-policy.js`: minimo 8 chars + blocklist) e `HTTP 401` (validacao exclusiva via `bcrypt.compare`).
- **O que falar:** "Antes o sistema aceitava senhas fracas de 6 ou 7 caracteres e ate uma senha fixa de admin no codigo. Agora aplicamos minimo de 8 caracteres com blocklist de senhas comuns (NIST SP 800-63B) e removemos toda comparacao em texto claro."

---

### Ataque #2 — IDOR em consulta de ticket de denuncia (`OWASP A01`)
- **Risco:** Qualquer pessoa (anonima ou outro usuario) conseguia ler a denuncia privada de terceiros apenas conhecendo ou chutando o protocolo `TK-XXXXXX`.
- **Onde estava (`antes`):** `backend/src/routes/report/report.routes.js:24` e `backend/src/services/report/report.query.service.js:15-110`.
- **Script:** `ataques/02-idor-ticket.sh <PROTOCOLO_OU_ID> [TOKEN_USER_B]`
- **Como rodar:**
  ```powershell
  curl.exe -i "http://localhost:3000/api/v1/reports/ticket/TK-XXXXXX"
  curl.exe -i -H "Authorization: Bearer <TOKEN_USER_B>" "http://localhost:3000/api/v1/reports/ticket/TK-XXXXXX"
  ```
- **Antes:** `HTTP 200` tanto anonimo quanto Usuario B vendo dados da denuncia do Usuario A.
- **Depois (`main`):** `HTTP 401` (anonimo) e `HTTP 403` (Usuario B). Apenas o autor (`reporterId === req.user.id`) ou `ADMIN`/`MODERATOR` recebe `200`.
- **O que falar:** "IDOR e quando trocamos o ID de um recurso na URL para ver dados de outra pessoa. Adicionamos `reporterId` na tabela `Report` e passamos a exigir autenticacao e verificacao de posse/papel."

---

### Ataque #3 — Rota administrativa sem checagem / Bypass loopback (`OWASP A01`)
- **Risco:** Em ambiente de desenvolvimento, qualquer requisicao local (`127.0.0.1` / `::1`) ganhava papel `ADMIN` automaticamente em `/api/v1/system/*` sem enviar token.
- **Onde estava (`antes`):** `backend/src/routes/system/system.routes.js:25-52`.
- **Script:** `ataques/03-rota-admin-bypass.sh [TOKEN_BUYER]`
- **Como rodar no PowerShell:**
  ```powershell
  curl.exe -i "http://localhost:3000/api/v1/system/status"
  curl.exe -i -H "Authorization: Bearer <TOKEN_BUYER>" "http://localhost:3000/api/v1/system/status"
  ```
- **Antes:** `HTTP 200` sem token em localhost.
- **Depois (`main`):** `HTTP 401` sem token e `HTTP 403` com usuario comum (`BUYER`). Apenas `ADMIN` autenticado recebe `200`.
- **O que falar:** "Removemos o bypass de loopback e aplicamos a regra de negar por padrao: todas as rotas `/system/*` exigem JWT valido e papel `ADMIN`."

---

### Ataque #4 — SQL Injection (`OWASP A05`)
- **Risco:** Em sistemas com concatenacao de strings SQL, payloads como `' OR '1'='1` permitem burlar login ou vazar todo o banco.
- **Onde estava (`antes`):** Auditadas consultas Prisma e `$queryRaw` em `backend/src/services/product/product.query.service.js:129-138`.
- **Script:** `ataques/04-sql-injection.sh`
- **Como rodar no PowerShell:**
  ```powershell
  curl.exe -i -X POST "http://localhost:3000/api/v1/auth/login" -H "Content-Type: application/json" -d '{\"email\":\"'\'' OR '\''1'\''='\''1\",\"password\":\"'\'' OR '\''1'\''='\''1\"}'
  curl.exe -i "http://localhost:3000/api/v1/products?search=%27%20OR%20%271%27=%271"
  ```
- **Antes e Depois:** **Ja estava protegido** pelo Prisma ORM e queries parametrizadas (login -> `400`/`429`; busca -> `200` com `0` resultados).
- **O que falar:** "Como o edital orienta, quando a protecao ja existe, comprovamos com evidencia: o Prisma parametriza automaticamente todas as queries e mesmo no `$queryRaw` usamos tagged templates seguros."

---

### Ataque #5 — Cross-Site Scripting armazenado e ausencia de CSP (`OWASP A05`)
- **Risco:** Sem `Content-Security-Policy` e com renderizacao via `innerHTML` sem escape HTML, um atacante poderia executar scripts no navegador de outros usuarios ou moderadores.
- **Onde estava (`antes`):** `backend/src/server.js:49` (`contentSecurityPolicy: false`) e `frontend/js/pages/admin/painel-moderacao.js`.
- **Script:** `ataques/05-xss-armazenado.sh [TOKEN_USUARIO]`
- **Como rodar no PowerShell:**
  ```powershell
  curl.exe -I "http://localhost:3000/"
  ```
- **Antes:** Header `Content-Security-Policy` **ausente**.
- **Depois (`main`):** Header `Content-Security-Policy` **ativo** (`default-src 'self'; object-src 'none'; frame-ancestors 'none'`), utilitario `frontend/js/core/utils/escape-html.js` criado, campos escapados em `painel-moderacao.js` e `<script>` removido pelo `sanitizeInput` na entrada.
- **O que falar:** "Aplicamos defesa em camadas: higienizacao no backend, escape HTML na saida do frontend e politica CSP ativa impedindo scripts nao autorizados."

---

### Ataque #6 — Forca bruta no login e enumeracao de usuarios (`OWASP A07`)
- **Risco:** Mensagens diferentes em `forgot-password` revelavam quais e-mails existem no sistema, e limite alto de tentativas facilitava adivinhacao de senhas.
- **Onde estava (`antes`):** `auth.password-reset.service.js:26-67`, `auth.identity.service.js:251-263`, `auth.routes.js:36-45`, `account.routes.js:39`.
- **Script:** `node ataques/06-brute-force-enumeracao.mjs`
- **Antes:** `forgot-password` retornava mensagens diferentes para e-mail existente vs inexistente; `/account` aceitava skip de rate limit via `x-test-runner`.
- **Depois (`main`):** Mensagens **identicas** em `forgot-password`, senha checada antes de status `BANNED`/`SUSPENDED`, `authLimiter` em `10 req/15min` por IP, bloqueio por e-mail apos 5 falhas, skip `x-test-runner` removido e logs estruturados A09 (`security-logger.js`).
- **O que falar:** "Agora um atacante nao consegue descobrir se um e-mail esta cadastrado pela mensagem de erro, e rajadas de tentativas levam bloqueio automatico `HTTP 429`."

---

### Ataque #7 — Sessao/Cookie inseguro e logout no servidor (`OWASP A07`)
- **Risco:** Sem cookies `HttpOnly`/`SameSite` e sem revogacao no servidor, um token copiado continuava valido mesmo depois de clicar em sair.
- **Onde estava (`antes`):** `auth.identity.controller.js`, `auth.routes.js`, `auth.middleware.js`.
- **Script:** `ataques/07-sessao-cookie-logout.sh <EMAIL> <SENHA>`
- **Antes:** Sem `Set-Cookie`, `POST /auth/logout` retornava `HTTP 404` e `GET /auth/me` apos sair continuava `HTTP 200`.
- **Depois (`main`):** Cookie `itaim_refresh` emitido com `HttpOnly; SameSite=Lax; Path=/api/v1/auth` (`Secure` em producao), campo `tokenVersion` em `User` e `POST /auth/logout` revogando a familia de refresh tokens e invalidando access tokens anteriores (`HTTP 401` no reuso).
- **O que falar:** "Implementamos logout real no servidor: quando o usuario sai, incrementamos `tokenVersion` no banco e revogamos os refresh tokens, impedindo que qualquer token copiado continue funcionando."

---

### Ataque #8 — CSRF em requisicao baseada em cookie (`OWASP A01/A07`)
- **Risco:** Com cookies de sessao ativos, uma pagina externa poderia tentar disparar requisicoes cross-site em nome da vitima.
- **Onde estava (`antes`):** Ausencia de `/api/v1/auth/csrf-token` e middleware CSRF.
- **Script:** Abra **`ataques/08-csrf-externo.html`** no navegador e clique no botao de teste.
- **Antes:** `/auth/csrf-token` retornava `404` e `/auth/refresh` retornava `500`.
- **Depois (`main`):** Middleware `csrf.middleware.js` (`Double Submit Cookie itaim_csrf` + header `X-CSRF-Token` comparado com `crypto.timingSafeEqual` + validacao de `Origin`), erro CORS padronizado em `HTTP 403 CORS_BLOCKED`.
- **O que falar:** "Essa pagina HTML externa tenta acionar `/auth/refresh` sem o token anti-CSRF. Tanto o `SameSite=Lax` quanto o middleware no servidor bloqueiam com `HTTP 403`."

---

### Ataque #9 — JWT fraco (`alg: none`, adulterado) e rotacao de refresh (`OWASP A07/A04`)
- **Risco:** Nao fixar algoritmo na verificacao, usar fallback hardcoded de `JWT_SECRET`, vazar `error.message` e nao rotacionar refresh tokens abre brecha para ataques de falsificacao e replay.
- **Onde estava (`antes`):** `auth.middleware.js:21,66,83`, `socket.manager.js:43`, `config/env.js:54`.
- **Script:** `node ataques/09-jwt-fraco-e-rotacao.mjs`
- **Antes:** Campo `error` interno vazava na resposta (`true`), `JWT_SECRET` tinha fallback estatico e nao havia refresh token rotativo.
- **Depois (`main`):** `{ algorithms: ['HS256'] }` fixo em todas as chamadas `jwt.verify`, fallback estatico removido de `env.js`, resposta generica sem campo `error`, tabela `RefreshToken` no Prisma e **deteccao de reuso** (se o token antigo for reusado, toda a familia `familyId` e revogada com `HTTP 401`).
- **O que falar:** "Mostramos o script tentando `alg: none` (`401`), assinatura adulterada (`401` sem vazamento de erro interno) e replay de refresh token antigo (`401` revogando toda a sessao)."

---

### Ataque #10 — Configuracao insegura e erros expostos (`OWASP A02/A10`)
- **Risco:** Retornar `stack trace` na API e deixar credenciais de desenvolvimento no frontend facilita reconhecimento e ataque direcionado.
- **Onde estava (`antes`):** `error.middleware.js:110-112`, `frontend/js/pages/admin/login-painel.js:25-79`, `server.js:49`.
- **Script:** `ataques/10-config-e-erros-expostos.sh`
- **Antes:** `POST /reviews/user/invalido` retornava `stack exposto=true`; `X-Frame-Options=SAMEORIGIN`; senhas de dev expostas em `login-painel.js`.
- **Depois (`main`):** `stack exposto=false` (erros ficam apenas no log do servidor), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `CSP` ativa, senhas removidas de `login-painel.js` e nenhum `.env` rastreado no Git.
- **O que falar:** "Provocamos um erro e mostramos que agora o cliente recebe apenas mensagem generica, sem stack trace, alem dos cabecalhos de seguranca do Helmet e zero segredos no repositorio."
