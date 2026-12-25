# Suite de Testes Automatizados de Seguranca (`backend/tests/security/`)

Os testes desta pasta simulam os ataques obrigatorios (OWASP Top 10:2025) e verificam as defesas implementadas na branch `main`.

- **Execucao:** `npm run test:security` (na raiz ou em `backend/`).
- **Pre-requisito para testes de API/Integracao:** banco PostgreSQL local de teste em execucao + servidor HTTP local em `http://localhost:3000`.
- **Verificacao rapida do ambiente:** `npm run test:preflight`.
