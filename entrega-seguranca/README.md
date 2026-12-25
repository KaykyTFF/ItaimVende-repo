# Seguranca da Aplicacao Web — Guia Completo (Docker + Testes + Gravacao do Video)

Este `README.md` fica dentro de `entrega-seguranca/` e reune tudo o que qualquer integrante da equipe precisa para **subir o Itaim Vende no Docker**, **testar as 10 vulnerabilidades (antes e depois)** e **gravar o video de ate 8 minutos**.

---

## 1. Arquivos desta Pasta (`entrega-seguranca/`)

| Arquivo / Pasta | Para que serve |
| :--- | :--- |
| `README.md` | Este guia completo de execucao no Docker e gravacao do video |
| `GUIA_DETALHADO_ATAQUES_PARA_EQUIPE_E_IA.md` | Explicacao detalhada dos 10 ataques + contexto/prompt pronto para enviar a IA de cada integrante |
| `RELATORIO_SEGURANCA_ITAIM_VENDE.pdf` | Relatorio final pronto em PDF (12 paginas, com diagrama, 10 fichas e 6 prints reais) |
| `RELATORIO_SEGURANCA_ITAIM_VENDE.md` | Versao editavel em Markdown do relatorio |
| `ROTEIRO_VIDEO_E_APRESENTACAO.md` | Divisao de tempo do video (<= 8 min) e da apresentacao ao vivo (<= 30 min) |
| `evidencias/antes.txt` | Saida real coletada contra a branch `antes` (`eb935a3`) |
| `evidencias/depois.txt` | Saida real coletada contra a branch `main` (corrigida) |
| `evidencias/run-probe.mjs` | Script que reproduz a coleta das evidencias `antes`/`depois` |
| `evidencias/prints/` | 6 prints PNG reais (site, login do painel, simulador CSRF e terminais) |

---

## 2. Pre-requisitos no PC de Cada Integrante

1. **Git** instalado.
2. **Node.js 20+ (ou 24)** instalado.
3. **Docker Desktop** aberto e mostrando **"Engine running"**.
4. *(Opcional no Windows)* **Git Bash** para rodar os scripts `.sh` em `ataques/` (ou use os comandos `curl.exe` do guia detalhado).

---

## 3. Passo a Passo para Rodar Tudo no Docker (Ambiente Isolado)

> **Importante:** Use apenas o banco local do Docker com **dados ficticios** (nunca rode ataques contra dados reais ou Supabase de producao).

### Passo 1 — Clonar e instalar dependencias
```powershell
git clone https://github.com/KaykyTFF/ItaimVende-repo.git
Set-Location ItaimVende-repo
npm run install:backend
```

### Passo 2 — Configurar o `backend/.env` local (sem segredos reais)
```powershell
Copy-Item backend\.env.test.example backend\.env -Force

# Gera um JWT_SECRET aleatorio forte (96 chars hex) no backend/.env local
node -e "const fs=require('fs'),c=require('crypto'); const p='backend/.env'; const s=c.randomBytes(48).toString('hex'); fs.writeFileSync(p, fs.readFileSync(p,'utf8').replace('substitua_por_uma_chave_secreta_forte_com_pelo_menos_64_caracteres', s));"
```

### Passo 3 — Subir o PostgreSQL 16 local no Docker
```powershell
docker compose -f docker-compose.test.yml up -d --wait
```
*(Confirme com `docker ps` que o container `itaimvende-postgres-test` esta `healthy` na porta `5432`).*

### Passo 4 — Criar tabelas, indices `unaccent` e dados ficticios
```powershell
npm --prefix backend run prisma:push
npm --prefix backend run db:indexes
npm --prefix backend run seed
```

### Passo 5 — Conferir tudo com o preflight
```powershell
npm run test:preflight
```
Saida esperada antes de subir a API: `Git=OK | DB=OK | API=OFFLINE`.

### Passo 6 — Iniciar a API (Terminal 1)
```powershell
npm run dev
```
Deixe esse terminal aberto. Agora `http://localhost:3000/api/v1/health` responde `200 OK`.

### Passo 7 — Rodar os testes automatizados (Terminal 2)
```powershell
npm run test:security   # Esperado na main: 13/13 aprovados
npm run test:unit       # Esperado na main: 82/82 aprovados
```

---

## 4. Como os Integrantes Podem Gravar o Video (Antes vs Depois)

Para gravar os ataques **funcionando na branch `antes`** e **falhando na branch `main`**, siga este fluxo seguro:

### A) Gravando a parte **DEPOIS (branch `main`)** — mais facil primeiro
1. Mantenha o container Docker e `npm run dev` rodando na `main`.
2. Abra `entrega-seguranca/ROTEIRO_VIDEO_E_APRESENTACAO.md` e `entrega-seguranca/GUIA_DETALHADO_ATAQUES_PARA_EQUIPE_E_IA.md`.
3. Grave os ataques escolhidos (recomendado: **#1, #2, #3, #7/#9 e #10**, no minimo 4).
4. Mostre tambem no final o comando `npm run test:security` passando **13/13**.

### B) Gravando a parte **ANTES (branch `antes`)**
> **Atencao:** Nao misture alteracoes nao commitadas ao trocar de branch.

1. Pare o `npm run dev` (`Ctrl + C`).
2. Mude para a branch original:
   ```powershell
   git checkout antes
   ```
3. Suba novamente a API (`npm run dev`). *(O banco local `itaimvende_test` continua funcionando porque os novos campos sao opcionais/aditivos).*
4. **Dica pratica:** se quiser ver os mesmos resultados da branch `antes` usando o script pronto, copie `entrega-seguranca/evidencias/antes.txt` ou execute os comandos `curl.exe` do guia detalhado (pois a pasta `ataques/` so existe na branch `main` — ou copie a pasta `ataques/` para fora antes de dar `git checkout antes`).
5. Grave a falha de seguranca acontecendo (`200 OK` sem token em `/system/status`, `200 OK` anonimo em `/reports/ticket/...`, `201` para senha curta, `stack` exposto etc.).
6. Ao terminar, pare o servidor e volte para a `main`:
   ```powershell
   git checkout main
   ```

---

## 5. Como Parar / Limpar o Docker ao Final

```powershell
# Apenas parar o container mantendo os dados ficticios
docker compose -f docker-compose.test.yml down

# Parar e apagar completamente o volume do banco de teste
docker compose -f docker-compose.test.yml down -v
```

---

## 6. Seguranca do Repositorio
- Nunca versione `backend/.env`, `backend/.env.supabase` ou senhas reais.
- Todos os ataques devem ser executados **exclusivamente em `http://localhost:3000`** com contas ficticias (Lei 12.737/2012).
