# Scripts de Simulacao de Ataques (`ataques/`)

Esta pasta reune os scripts de verificacao e prova **antes/depois** das 10 vulnerabilidades obrigatorias do projeto **Seguranca de uma Aplicacao Web (OWASP Top 10:2025)**.

## Regras Eticas e de Escopo

- **Uso exclusivo local:** Execute os scripts apenas contra a propria instancia do Itaim Vende em `http://localhost:3000` (ou container local de teste).
- **Dados ficticios apenas:** Utilize exclusivamente o banco de teste local (`docker-compose.test.yml`) e contas ficticias geradas pelos scripts/seed. Nunca execute testes contra sistemas de terceiros ou dados reais de usuarios (Lei 12.737/2012).
- **Fluxo de comparacao:**
  1. Na branch `antes` (codigo original), os scripts demonstram as vulnerabilidades exploraveis (ou comprovam protecoes ja existentes, como ORM parametrizado contra SQL Injection).
  2. Na branch `main` (apos as correcoes), os mesmos ataques devem falhar com os controles adequados (`400`, `401`, `403`, `429`, escaping/CSP, rotacao de token etc.).

## Mapeamento Planejado (OWASP Top 10:2025)

1. `01-senha-politica-nist.js` / `.sh` — Senhas fracas / hardcoded admin (`A04`)
2. `02-idor.sh` — Acesso indevido a recursos/tickets de outro usuario (`A01`)
3. `03-rota-admin-bypass.sh` — Acesso administrativo / bypass loopback sem papel ADMIN (`A01`)
4. `04-sql-injection.sh` — Tentativa de `' OR '1'='1` em login e busca (`A05`)
5. `05-xss-armazenado.sh` — Payload `<script>` e ausencia de CSP (`A05`)
6. `06-brute-force-enumeracao.js` — Forca bruta e comparacao de mensagens de erro (`A07`)
7. `07-sessao-cookie-logout.sh` — Reuso de token/sessao apos logout e atributos de cookie (`A07`)
8. `08-csrf-externo.html` — Pagina externa enviando requisicao em nome da vitima (`A01/Sessao`)
9. `09-jwt-fraco-e-rotacao.js` — `alg: none`, token adulterado, expirado e reuso de refresh (`A07, A04`)
10. `10-config-e-erros-expostos.sh` — Stack trace exposto, cabecalhos e segredos no codigo (`A02, A10`)
