# Roteiro do Video (<= 8 min) e Apresentacao ao Vivo (<= 30 min)

## Parte 1 — Roteiro do Video Demonstrativo (Meta: 7 minutos)

O edital pede **pelo menos 4 ataques antes e depois da correcao**. Recomendamos demonstrar **5 ataques** de alto impacto visual:

| Tempo | Bloco | O que mostrar na tela |
| :--- | :--- | :--- |
| `0:00 – 0:45` | Introducao | Apresentar o **Itaim Vende**, a branch `antes` (codigo original em `eb935a3`), a branch `main` corrigida e o banco isolado PostgreSQL no Docker (`localhost:5432`). |
| `0:45 – 2:00` | Ataque #3 — Bypass Admin (`A01`) | Executar `ataques/03-rota-admin-bypass.sh`. **Antes:** `GET /api/v1/system/status` sem token retorna **`200 OK`** via loopback `127.0.0.1`. **Depois:** retorna **`401 Unauthorized`** sem token e **`403 Forbidden`** com conta `BUYER`. |
| `2:00 – 3:15` | Ataque #2 — IDOR em Ticket (`A01`) | Executar `ataques/02-idor-ticket.sh`. **Antes:** anonimo e Usuario B recebem **`200 OK`** vendo denuncia de Usuario A. **Depois:** **`401`** (anonimo) e **`403`** (Usuario B). |
| `3:15 – 4:30` | Ataque #1 — Senha fraca / hardcoded (`A04`) | Executar `ataques/01-senha-politica-nist.sh`. **Antes:** cadastro com `"123456a"` retorna **`201`** e login `admin` hardcoded retorna **`200`**. **Depois:** **`400`** (politica NIST >= 8 + blocklist) e **`401`**. |
| `4:30 – 5:45` | Ataque #7 & #9 — Sessao/Logout + Refresh Rotation (`A07`) | Executar `ataques/07-sessao-cookie-logout.sh` e `ataques/09-jwt-fraco-e-rotacao.mjs`. **Antes:** sem cookie `HttpOnly`, `/logout` retorna `404` e token copiado continua **`200`**. **Depois:** cookie `itaim_refresh` (`HttpOnly; SameSite=Lax`), `/logout` **`200`**, reuso do access token **`401`**, reuso de refresh antigo **`401`** (familia revogada). |
| `5:45 – 6:40` | Ataque #5 & #10 — CSP + Stack Trace (`A05/A10`) | Executar `ataques/10-config-e-erros-expostos.sh`. **Antes:** `CSP` ausente e `stack exposto=true`. **Depois:** `CSP` ativa, `X-Frame-Options: DENY` e sem `stack` no JSON. |
| `6:40 – 7:15` | Fechamento | Rodar `npm run test:security` (**13/13 aprovados**) e `npm run test:unit` (**82/82 aprovados**). |

---

## Parte 2 — Roteiro da Apresentacao ao Vivo (Ate 30 minutos)

1. **Contexto e Arquitetura (4 min):**
   - Marketplace regional Itaim Vende (Node.js, Express 5, Prisma ORM, PostgreSQL 16 Docker local, Socket.IO).
   - Git workflow: branch `antes` (`eb935a3`) vs `main`.
2. **Resumo das 10 Vulnerabilidades OWASP Top 10:2025 (8 min):**
   - Passar pelo quadro-resumo de todas as 10 fichas do relatorio PDF.
   - Destacar que #4 (SQL Injection) ja estava protegido por Prisma ORM e queries parametrizadas (`$queryRaw`), comprovado pelos testes.
   - Destacar entregas extras implementadas: logs estruturados de seguranca **A09** (`security-logger.js`) e auditoria de dependencias **A03** (`npm audit`).
3. **Demonstracao ao Vivo de 2 Ataques Escolhidos pelo Professor (10 min):**
   - Ter o terminal aberto na raiz do projeto, Docker ativo (`itaimvende-postgres-test`), API rodando (`npm run dev`) e scripts em `ataques/` prontos para execucao imediata:
     - Se o professor pedir **CSRF (#8):** abrir `ataques/08-csrf-externo.html` e mostrar bloqueio `403`.
     - Se pedir **JWT (#9):** rodar `node ataques/09-jwt-fraco-e-rotacao.mjs`.
     - Se pedir **Brute-force / Enumeracao (#6):** rodar `node ataques/06-brute-force-enumeracao.mjs`.
     - Se pedir **Admin/IDOR (#2/#3):** rodar `ataques/02-idor-ticket.sh` ou `03-rota-admin-bypass.sh`.
4. **Execucao da Suite Automatizada e Licoes Aprendidas (5 min):**
   - Rodar `npm run test:security` (`13/13`) e mostrar o relatorio PDF.
5. **Arguicao (3 min).**
