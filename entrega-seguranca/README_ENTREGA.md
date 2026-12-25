# Pasta de Entrega — Projeto de Seguranca de Aplicacoes Web (Itaim Vende)

Instituicao: **IFPI — Campus Paulistana**  
Disciplina: **Seguranca de Aplicacoes Web / Programacao para Internet II**  
Data de Entrega: **04/01/2027**  
Opcao Escolhida: **Opcao A — Aplicacao existente (`Itaim Vende`)**  
Branch Original Preservada: **`antes`** (commit `eb935a3`)  
Branch Corrigida: **`main`**

## Conteudo desta pasta (`entrega-seguranca/`)

| Arquivo / Pasta | Descricao |
| :--- | :--- |
| `RELATORIO_SEGURANCA_ITAIM_VENDE.pdf` | Relatorio final formatado (8 a 15 paginas) com diagrama, 10 fichas OWASP Top 10:2025, evidencias e prints reais |
| `RELATORIO_SEGURANCA_ITAIM_VENDE.md` | Versao editavel em Markdown do relatorio completo |
| `ROTEIRO_VIDEO_E_APRESENTACAO.md` | Roteiro para o video de ate 8 min (4+ ataques antes/depois) e apresentacao ao vivo (ate 30 min) |
| `evidencias/antes.txt` | Saida real coletada contra o codigo original (`antes` / `eb935a3`) |
| `evidencias/depois.txt` | Saida real coletada apos as correcoes na branch `main` |
| `evidencias/run-probe.mjs` | Script reprodutivel de coleta das evidencias |
| `evidencias/prints/` | Prints PNG reais do site, simulador CSRF e terminais antes/depois/testes |

## Como reproduzir tudo localmente (sem segredos reais)

### 1. Subir o banco PostgreSQL ficticio no Docker
```powershell
docker compose -f docker-compose.test.yml up -d --wait
```

### 2. Configurar o `.env` local de teste
Copie `backend/.env.test.example` para `backend/.env` e substitua `JWT_SECRET` por uma chave aleatoria forte (64+ caracteres). Nunca versione `backend/.env`.

```powershell
npm --prefix backend run prisma:push
npm --prefix backend run db:indexes
npm --prefix backend run seed
```

### 3. Verificar ambiente e iniciar a API
```powershell
npm run test:preflight
npm run dev
```

### 4. Executar os testes automatizados
```powershell
npm run test:unit       # 82/82 testes unitarios
npm run test:security   # 13/13 testes de seguranca (3 pre-requisitos + 10 OWASP Top 10:2025)
```

### 5. Executar os scripts de ataque (`ataques/`)
Todos os scripts em `ataques/` apontam **exclusivamente para `http://localhost:3000`** e utilizam **dados ficticios**:
- `ataques/01-senha-politica-nist.sh`
- `ataques/02-idor-ticket.sh`
- `ataques/03-rota-admin-bypass.sh`
- `ataques/04-sql-injection.sh`
- `ataques/05-xss-armazenado.sh`
- `ataques/06-brute-force-enumeracao.mjs`
- `ataques/07-sessao-cookie-logout.sh`
- `ataques/08-csrf-externo.html` (abrir no navegador)
- `ataques/09-jwt-fraco-e-rotacao.mjs`
- `ataques/10-config-e-erros-expostos.sh`
